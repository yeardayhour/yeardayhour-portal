from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import time
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

STATIC_DIR = Path(__file__).parent / "static"
DATA_FILE = Path(os.environ.get("REFLEX_DATA_FILE", "/data/scores.json"))
KST = timezone(timedelta(hours=9))
NO_CACHE_HEADERS = {
    "Cache-Control": "no-cache, no-store, must-revalidate",
    "Pragma": "no-cache",
    "Expires": "0",
}

MODE_RULES = {
    "reaction": {"min": 80, "max": 2000, "lower_better": True},
    "aim": {"min": 120, "max": 3000, "lower_better": True},
    "sequence": {"min": 1, "max": 50, "lower_better": False},
    "number": {"min": 3, "max": 30, "lower_better": False},
    "chimp": {"min": 4, "max": 25, "lower_better": False},
}

app = FastAPI(title="ReflexLab Arena", docs_url=None, redoc_url=None)
_rate_hits: dict[str, list[float]] = {}


def _check_rate(ip: str, limit: int = 15, window: float = 60.0) -> bool:
    now = time.time()
    recent = [t for t in _rate_hits.get(ip, []) if now - t < window]
    if len(recent) >= limit:
        _rate_hits[ip] = recent
        return False
    recent.append(now)
    _rate_hits[ip] = recent
    return True


def _load_scores() -> dict[str, list[dict[str, Any]]]:
    if not DATA_FILE.exists():
        return {m: [] for m in MODE_RULES}
    try:
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return {m: [] for m in MODE_RULES}
        return {m: (data.get(m) if isinstance(data.get(m), list) else []) for m in MODE_RULES}
    except Exception:
        return {m: [] for m in MODE_RULES}


def _save_scores(data: dict[str, list[dict[str, Any]]]) -> None:
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp = DATA_FILE.with_suffix(f".tmp.{os.getpid()}.{int(time.time() * 1000)}")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, DATA_FILE)


def _sorted_top(mode: str, entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    lower_better = MODE_RULES[mode]["lower_better"]
    key_fn = (lambda e: (e["value"], e.get("ts", 0))) if lower_better else (lambda e: (-e["value"], e.get("ts", 0)))
    return sorted(entries, key=key_fn)[:15]


class ScoreSubmission(BaseModel):
    mode: str
    nickname: str
    value: float


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/leaderboard")
def get_leaderboard():
    raw = _load_scores()
    return {
        "modes": {m: _sorted_top(m, raw.get(m, [])) for m in MODE_RULES},
    }


@app.post("/api/scores")
def submit_score(body: ScoreSubmission, request: Request):
    xff = request.headers.get("x-forwarded-for", "")
    ip = xff.split(",")[0].strip() if xff else (request.client.host if request.client else "unknown")
    if not _check_rate(ip):
        raise HTTPException(status_code=429, detail="잠시 후 다시 시도해 주세요.")

    mode = body.mode.strip().lower()
    if mode not in MODE_RULES:
        raise HTTPException(status_code=400, detail="지원하지 않는 모드입니다.")

    nick = body.nickname.strip()[:16]
    if not nick:
        raise HTTPException(status_code=400, detail="닉네임을 입력해 주세요.")

    rule = MODE_RULES[mode]
    val = round(float(body.value), 1) if rule["lower_better"] else int(round(float(body.value)))
    if val < rule["min"] or val > rule["max"]:
        raise HTTPException(status_code=400, detail="유효하지 않은 점수 범위입니다.")

    raw = _load_scores()
    entry = {
        "nickname": nick,
        "value": val,
        "date": datetime.now(KST).strftime("%Y-%m-%d %H:%M"),
        "ts": time.time(),
    }
    bucket = raw.get(mode, [])
    bucket.append(entry)
    top = _sorted_top(mode, bucket)
    raw[mode] = top
    _save_scores(raw)

    rank = None
    for idx, item in enumerate(top):
        if item["ts"] == entry["ts"] and item["nickname"] == entry["nickname"]:
            rank = idx + 1
            break

    return {
        "success": True,
        "mode": mode,
        "rank": rank,
        "modes": {m: _sorted_top(m, raw.get(m, [])) for m in MODE_RULES},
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
