from pathlib import Path
import secrets
import time
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

STATIC_DIR = Path(__file__).parent / "static"
NO_CACHE_HEADERS = {
    "Cache-Control": "no-cache, no-store, must-revalidate",
    "Pragma": "no-cache",
    "Expires": "0",
}

ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
MAX_ROOMS = 200
ROOM_TTL_SEC = 6 * 3600
ROWS = 12  # 0..7 = synth notes high->low, 8=HiHat, 9=Clap, 10=Snare, 11=Kick
STEPS = 16
VALID_SCALES = {"pentatonic", "citypop", "lofi_minor", "chiptune"}

app = FastAPI(title="SoundMesh Studio", docs_url=None, redoc_url=None)
rooms: dict[str, dict[str, Any]] = {}
_rng = secrets.SystemRandom()


def _bjorklund(pulses: int, steps: int = STEPS, rotate: int = 0) -> list[bool]:
    """Generate an even Euclidean rhythm of `pulses` hits over `steps` slots."""
    pulses = max(0, min(steps, pulses))
    if pulses == 0:
        return [False] * steps
    pattern = [(i * pulses) % steps < pulses for i in range(steps)]
    r = rotate % steps
    return pattern[-r:] + pattern[:-r] if r else pattern


def _empty_grid() -> list[list[bool]]:
    return [[False] * STEPS for _ in range(ROWS)]


def generate_euclidean_pattern(style: str = "lofi") -> dict[str, Any]:
    grid = _empty_grid()
    if style == "citypop":
        bpm, swing, scale, cutoff, echo = 114, 14, "citypop", 3400, 0.34
        grid[11] = _bjorklund(4, STEPS, 0)     # Kick: 4-on-floor
        grid[10] = _bjorklund(2, STEPS, 4)     # Snare: 2 & 4
        grid[9] = _bjorklund(3, STEPS, 4)      # Clap accent
        grid[8] = _bjorklund(9, STEPS, 1)      # Syncopated hat
        arp = [7, 5, 3, 2, 4, 1, 3, 0]
        for s in range(STEPS):
            if s % 2 == 0 or _rng.random() < 0.3:
                row = arp[(s + _rng.randint(0, 1)) % len(arp)]
                grid[row][s] = True
    elif style == "house":
        bpm, swing, scale, cutoff, echo = 126, 8, "pentatonic", 4200, 0.28
        grid[11] = _bjorklund(4, STEPS, 0)
        grid[9] = _bjorklund(2, STEPS, 4)
        grid[8] = _bjorklund(8, STEPS, 2)
        grid[10] = _bjorklund(3, STEPS, 3)
        chord_steps = [0, 3, 6, 10, 12, 14]
        for idx, s in enumerate(chord_steps):
            grid[(idx * 2 + 1) % 8][s] = True
            grid[(idx * 2 + 4) % 8][s] = True
    elif style == "chiptune":
        bpm, swing, scale, cutoff, echo = 142, 0, "chiptune", 7200, 0.18
        grid[11] = _bjorklund(5, STEPS, 0)
        grid[10] = _bjorklund(4, STEPS, 2)
        grid[8] = _bjorklund(12, STEPS, 0)
        melody = _bjorklund(11, STEPS, _rng.randint(0, 3))
        note = 4
        for s in range(STEPS):
            if melody[s]:
                note = max(0, min(7, note + _rng.choice([-2, -1, 1, 2])))
                grid[note][s] = True
    else:  # lofi
        bpm, swing, scale, cutoff, echo = 88, 22, "lofi_minor", 1900, 0.44
        grid[11] = _bjorklund(3, STEPS, 0)
        grid[10] = _bjorklund(2, STEPS, 4)
        grid[8] = _bjorklund(7, STEPS, 1)
        grid[9] = _bjorklund(1, STEPS, 12)
        for s in (0, 3, 6, 8, 11, 14):
            row = _rng.choice([1, 2, 3, 4, 5, 6, 7])
            grid[row][s] = True
            if s in (0, 8):
                grid[min(7, row + 2)][s] = True

    return {
        "style": style,
        "bpm": bpm,
        "swing": swing,
        "scale": scale,
        "cutoff": cutoff,
        "echo": echo,
        "grid": grid,
    }


def _prune_rooms() -> None:
    now = time.time()
    expired = [
        c for c, r in rooms.items() if not r["clients"] and (now - r["updated_at"]) > ROOM_TTL_SEC
    ]
    for c in expired:
        rooms.pop(c, None)
    if len(rooms) >= MAX_ROOMS:
        oldest = sorted(rooms.items(), key=lambda kv: (len(kv[1]["clients"]) > 0, kv[1]["updated_at"]))
        for c, _ in oldest[: max(1, len(rooms) - MAX_ROOMS + 1)]:
            rooms.pop(c, None)


def _new_code() -> str:
    for _ in range(32):
        code = "".join(secrets.choice(ROOM_ALPHABET) for _ in range(6))
        if code not in rooms:
            return code
    raise RuntimeError("Could not allocate room code")


def _sanitize_grid(raw: Any) -> list[list[bool]]:
    if not isinstance(raw, list) or len(raw) != ROWS:
        return generate_euclidean_pattern("citypop")["grid"]
    out = []
    for r in raw:
        if not isinstance(r, list) or len(r) != STEPS:
            out.append([False] * STEPS)
        else:
            out.append([bool(v) for v in r])
    return out


def _clamp_params(room: dict[str, Any], payload: dict[str, Any]) -> None:
    if "bpm" in payload:
        try:
            room["bpm"] = max(60, min(180, int(payload["bpm"])))
        except (TypeError, ValueError):
            pass
    if "swing" in payload:
        try:
            room["swing"] = max(0, min(40, int(payload["swing"])))
        except (TypeError, ValueError):
            pass
    if "scale" in payload and payload["scale"] in VALID_SCALES:
        room["scale"] = payload["scale"]
    if "cutoff" in payload:
        try:
            room["cutoff"] = max(400, min(8000, int(payload["cutoff"])))
        except (TypeError, ValueError):
            pass
    if "echo" in payload:
        try:
            room["echo"] = max(0.0, min(0.65, round(float(payload["echo"]), 2)))
        except (TypeError, ValueError):
            pass


def serialize_room(code: str, room: dict[str, Any]) -> dict[str, Any]:
    return {
        "code": code,
        "bpm": room["bpm"],
        "swing": room["swing"],
        "scale": room["scale"],
        "cutoff": room["cutoff"],
        "echo": room["echo"],
        "grid": room["grid"],
        "participants": [{"nickname": c["nickname"], "client_id": c["client_id"]} for c in room["clients"]],
    }


async def broadcast(code: str, message: dict[str, Any]) -> None:
    room = rooms.get(code)
    if not room:
        return
    dead = []
    for c in list(room["clients"]):
        try:
            await c["ws"].send_json(message)
        except Exception:
            dead.append(c)
    for d in dead:
        if d in room["clients"]:
            room["clients"].remove(d)


class CreateRoomBody(BaseModel):
    bpm: int | None = None
    swing: int | None = None
    scale: str | None = None
    cutoff: int | None = None
    echo: float | None = None
    grid: list[list[bool]] | None = None


@app.get("/api/health")
def health():
    _prune_rooms()
    return {"status": "ok", "rooms": len(rooms)}


@app.post("/api/rooms")
def create_room(body: CreateRoomBody | None = None):
    _prune_rooms()
    code = _new_code()
    preset = generate_euclidean_pattern("citypop")
    room: dict[str, Any] = {
        "bpm": preset["bpm"],
        "swing": preset["swing"],
        "scale": preset["scale"],
        "cutoff": preset["cutoff"],
        "echo": preset["echo"],
        "grid": preset["grid"],
        "clients": [],
        "updated_at": time.time(),
    }
    if body:
        data = body.model_dump(exclude_none=True)
        _clamp_params(room, data)
        if "grid" in data:
            room["grid"] = _sanitize_grid(data["grid"])
    rooms[code] = room
    return {"code": code, "state": serialize_room(code, room)}


@app.get("/api/rooms/{code}")
def get_room(code: str):
    _prune_rooms()
    code = code.strip().upper()
    room = rooms.get(code)
    if not room:
        raise HTTPException(status_code=404, detail="방을 찾을 수 없습니다.")
    return {"code": code, "participants": len(room["clients"])}


@app.get("/api/euclidean/{style}")
def api_euclidean(style: str):
    return generate_euclidean_pattern(style)


@app.websocket("/ws/{code}")
async def room_ws(websocket: WebSocket, code: str):
    code = code.strip().upper()
    room = rooms.get(code)
    if not room:
        await websocket.close(code=4404, reason="Room not found")
        return

    await websocket.accept()
    client: dict[str, Any] = {
        "ws": websocket,
        "nickname": "뮤지션",
        "client_id": secrets.token_hex(6),
    }
    room["clients"].append(client)
    room["updated_at"] = time.time()

    try:
        await broadcast(code, {"type": "state", "state": serialize_room(code, room)})
        while True:
            msg = await websocket.receive_json()
            if not isinstance(msg, dict):
                continue
            mtype = msg.get("type")
            room["updated_at"] = time.time()

            if mtype == "join":
                nick = str(msg.get("nickname", "")).strip()[:16]
                cid = str(msg.get("client_id", "")).strip()[:64]
                if nick:
                    client["nickname"] = nick
                if cid:
                    client["client_id"] = cid
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "toggle_cell":
                r = msg.get("row")
                s = msg.get("step")
                val = msg.get("value")
                if isinstance(r, int) and isinstance(s, int) and 0 <= r < ROWS and 0 <= s < STEPS:
                    new_val = bool(val) if isinstance(val, bool) else (not room["grid"][r][s])
                    room["grid"][r][s] = new_val
                    await broadcast(
                        code,
                        {"type": "cell", "row": r, "step": s, "value": new_val},
                    )

            elif mtype == "set_params":
                _clamp_params(room, msg)
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "set_grid":
                room["grid"] = _sanitize_grid(msg.get("grid"))
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "euclidean":
                style = str(msg.get("style", "lofi"))
                pat = generate_euclidean_pattern(style)
                room["bpm"] = pat["bpm"]
                room["swing"] = pat["swing"]
                room["scale"] = pat["scale"]
                room["cutoff"] = pat["cutoff"]
                room["echo"] = pat["echo"]
                room["grid"] = pat["grid"]
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "clear":
                room["grid"] = _empty_grid()
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})
    except WebSocketDisconnect:
        pass
    finally:
        if client in room["clients"]:
            room["clients"].remove(client)
        room["updated_at"] = time.time()
        await broadcast(code, {"type": "state", "state": serialize_room(code, room)})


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
