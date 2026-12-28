from pathlib import Path
import time
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel
import numpy as np

# Verbatim 57-byte weight string from Miles Cranmer's 154-byte MNIST classifier
WEIGHT_BYTES = (
    b"+0GZe1hI-YUmra./_J&UyWxx=xq3f"
    b"+2_e|#p&fw&0 &SsG-R.b%]Ho@9P"
)

# Exploit signed 64-bit integer overflow to unpack a (10, 57) weight matrix
W = np.array([*WEIGHT_BYTES], dtype=np.int64) ** np.c_[11:21]

# Precompute normalized weights for the 10x57 heatmap visualization
WEIGHTS_NORMALIZED = (W.astype(np.float64) / float(2**63)).tolist()

# Precompute coordinate grids for fast affine TTA views
_GRID_Y, _GRID_X = np.indices((28, 28), dtype=np.float64)

STATIC_DIR = Path(__file__).parent / "static"

NO_CACHE_HEADERS = {
    "Cache-Control": "no-cache, no-store, must-revalidate",
    "Pragma": "no-cache",
    "Expires": "0",
}

app = FastAPI(title="MNIST 154B Playground", docs_url=None, redoc_url=None)


class PredictRequest(BaseModel):
    grid: list[Any]
    mode: Literal["enhanced", "original", "raw"] = "enhanced"


def _raw_infer(X: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Run the exact verbatim Miles Cranmer 154-byte NumPy formula."""
    d = np.gradient
    features = np.fft.irfftn(X * d(d(X))).T[:, :3].flat[:57]
    scores = (W @ features).astype(np.float64)
    return scores, features.astype(np.float64)


def _bilinear_sample(img: np.ndarray, ys: np.ndarray, xs: np.ndarray) -> np.ndarray:
    h, w = img.shape
    x0 = np.floor(xs).astype(np.int32)
    y0 = np.floor(ys).astype(np.int32)
    x1 = x0 + 1
    y1 = y0 + 1
    wx = xs - x0
    wy = ys - y0

    def sample(yy: np.ndarray, xx: np.ndarray) -> np.ndarray:
        valid = (yy >= 0) & (yy < h) & (xx >= 0) & (xx < w)
        return np.where(valid, img[np.clip(yy, 0, h - 1), np.clip(xx, 0, w - 1)], 0.0)

    return (
        sample(y0, x0) * (1.0 - wx) * (1.0 - wy)
        + sample(y0, x1) * wx * (1.0 - wy)
        + sample(y1, x0) * (1.0 - wx) * wy
        + sample(y1, x1) * wx * wy
    )


def _affine_view(
    img: np.ndarray,
    dx: float = 0.0,
    dy: float = 0.0,
    deg: float = 0.0,
    scale: float = 1.0,
) -> np.ndarray:
    cx, cy = 13.5, 13.5
    rad = np.deg2rad(-deg)
    cos_a = np.cos(rad) / scale
    sin_a = np.sin(rad) / scale
    xr = _GRID_X - cx - dx
    yr = _GRID_Y - cy - dy
    src_x = cx + cos_a * xr - sin_a * yr
    src_y = cy + sin_a * xr + cos_a * yr
    return _bilinear_sample(img, src_y, src_x)


def _score_stats(scores: np.ndarray) -> tuple[list[float], float]:
    """Convert raw argmin scores into [0,1] bar affinities and softmax confidence %."""
    min_s = float(np.min(scores))
    max_s = float(np.max(scores))
    span = max_s - min_s
    if span > 1e-12:
        affinities = (max_s - scores) / span
    else:
        affinities = np.full(10, 0.5, dtype=np.float64)

    std = float(np.std(scores))
    if std > 1e-12:
        z = (scores - float(np.mean(scores))) / std
        logits = -z * 2.2
        logits = logits - float(np.max(logits))
        probs = np.exp(logits)
        probs /= float(np.sum(probs))
        confidence = round(float(probs[int(np.argmin(scores))]) * 100.0, 1)
    else:
        confidence = 10.0

    return [round(float(a), 4) for a in affinities], confidence


def _tta_infer(X: np.ndarray) -> tuple[np.ndarray, int, int, int]:
    """Evaluate 9 affine views using the exact same 154-byte weight matrix."""
    views = [
        (X, 2.5),
        (_affine_view(X, dx=0.8), 1.0),
        (_affine_view(X, dx=-0.8), 1.0),
        (_affine_view(X, dy=0.8), 1.0),
        (_affine_view(X, dy=-0.8), 1.0),
        (_affine_view(X, deg=5.5), 1.0),
        (_affine_view(X, deg=-5.5), 1.0),
        (_affine_view(X, scale=0.93), 0.9),
        (_affine_view(X, scale=1.07), 0.9),
    ]

    acc = np.zeros(10, dtype=np.float64)
    w_sum = 0.0
    votes: list[int] = []

    for view_img, wt in views:
        s, _ = _raw_infer(view_img)
        votes.append(int(np.argmin(s)))
        std = float(np.std(s))
        if std > 1e-12:
            s = (s - float(np.mean(s))) / std
        else:
            s = s - float(np.mean(s))
        acc += wt * s
        w_sum += wt

    tta_scores = acc / w_sum
    pred = int(np.argmin(tta_scores))
    consensus_votes = sum(1 for v in votes if v == pred)
    return tta_scores, pred, consensus_votes, len(views)


def _parse_grid(grid: list[Any]) -> np.ndarray:
    try:
        arr = np.asarray(grid, dtype=np.float64)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail="Invalid numeric grid.") from exc

    if arr.shape == (784,):
        arr = arr.reshape((28, 28))
    elif arr.shape != (28, 28):
        raise HTTPException(status_code=400, detail="Grid must be 28x28 or 784 floats.")

    if not np.all(np.isfinite(arr)):
        raise HTTPException(status_code=400, detail="Grid contains non-finite values.")

    return np.clip(arr, 0.0, 1.0)


@app.get("/api/health")
def health():
    return {"status": "ok", "bytes": 154, "numpy": np.__version__}


@app.get("/api/weights")
def get_weights():
    return {
        "byte_string": WEIGHT_BYTES.decode("ascii"),
        "byte_length": len(WEIGHT_BYTES),
        "shape": [int(W.shape[0]), int(W.shape[1])],
        "weights_normalized": WEIGHTS_NORMALIZED,
    }


@app.post("/api/predict")
def predict(req: PredictRequest):
    X = _parse_grid(req.grid)

    if float(np.max(X)) <= 1e-6:
        return {
            "blank": True,
            "mode": req.mode,
            "prediction": None,
            "original": None,
            "enhanced": None,
            "scores": [0.0] * 10,
            "affinities": [0.0] * 10,
            "confidence": 0.0,
            "features": [0.0] * 57,
            "elapsed_ms": 0.0,
        }

    # 1. Exact verbatim 1-shot 154-byte inference
    t0 = time.perf_counter()
    orig_scores, features = _raw_infer(X)
    orig_pred = int(np.argmin(orig_scores))
    orig_elapsed = round((time.perf_counter() - t0) * 1000.0, 2)
    orig_affinities, orig_conf = _score_stats(orig_scores)

    original_result = {
        "prediction": orig_pred,
        "scores": [float(s) for s in orig_scores],
        "affinities": orig_affinities,
        "confidence": orig_conf,
        "elapsed_ms": orig_elapsed,
    }

    # 2. Enhanced 9-view TTA inference (exact same 154B weights)
    t1 = time.perf_counter()
    enh_scores, enh_pred, consensus_votes, total_views = _tta_infer(X)
    enh_elapsed = round((time.perf_counter() - t1) * 1000.0, 2)
    enh_affinities, enh_conf = _score_stats(enh_scores)

    enhanced_result = {
        "prediction": enh_pred,
        "scores": [float(s) for s in enh_scores],
        "affinities": enh_affinities,
        "confidence": enh_conf,
        "consensus_votes": consensus_votes,
        "total_views": total_views,
        "elapsed_ms": enh_elapsed,
    }

    active = enhanced_result if req.mode == "enhanced" else original_result

    return {
        "blank": False,
        "mode": req.mode,
        "prediction": active["prediction"],
        "scores": active["scores"],
        "affinities": active["affinities"],
        "confidence": active["confidence"],
        "elapsed_ms": active["elapsed_ms"],
        "original": original_result,
        "enhanced": enhanced_result,
        "features": [float(f) for f in features],
    }


def _serve_static(filename: str):
    target = STATIC_DIR / filename
    if not target.is_file():
        return JSONResponse({"error": "Not found"}, status_code=404)
    return FileResponse(target, headers=NO_CACHE_HEADERS)


@app.get("/")
def index():
    return _serve_static("index.html")


@app.get("/styles.css")
def styles():
    return _serve_static("styles.css")


@app.get("/app.js")
def app_js():
    return _serve_static("app.js")
