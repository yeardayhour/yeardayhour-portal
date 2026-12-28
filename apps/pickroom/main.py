from datetime import datetime, timedelta, timezone
from itertools import combinations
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
MAX_HISTORY = 20
KST = timezone(timedelta(hours=9))
TEAM_LABELS = ["A팀", "B팀", "C팀", "D팀"]

app = FastAPI(title="PickRoom Party Decision Studio", docs_url=None, redoc_url=None)
rooms: dict[str, dict[str, Any]] = {}
_rng = secrets.SystemRandom()


def _kst_now_str() -> str:
    return datetime.now(KST).strftime("%H:%M:%S")


def _prune_rooms() -> None:
    now = time.time()
    expired = [
        code
        for code, room in rooms.items()
        if not room["clients"] and (now - room["updated_at"]) > ROOM_TTL_SEC
    ]
    for code in expired:
        rooms.pop(code, None)
    if len(rooms) >= MAX_ROOMS:
        # Evict oldest empty room first, else oldest overall
        candidates = sorted(
            rooms.items(),
            key=lambda kv: (len(kv[1]["clients"]) > 0, kv[1]["updated_at"]),
        )
        for code, _ in candidates[: max(1, len(rooms) - MAX_ROOMS + 1)]:
            rooms.pop(code, None)


def _new_code() -> str:
    for _ in range(32):
        code = "".join(secrets.choice(ROOM_ALPHABET) for _ in range(6))
        if code not in rooms:
            return code
    raise RuntimeError("Could not allocate unique room code")


def _default_items() -> list[dict[str, Any]]:
    return [
        {"id": "i1", "label": "김치찌개", "weight": 2, "excluded": False},
        {"id": "i2", "label": "돈까스", "weight": 2, "excluded": False},
        {"id": "i3", "label": "쌀국수", "weight": 1, "excluded": False},
        {"id": "i4", "label": "국밥", "weight": 2, "excluded": False},
        {"id": "i5", "label": "햄버거", "weight": 1, "excluded": False},
    ]


def _default_players() -> list[dict[str, Any]]:
    return [
        {"name": "민수", "score": 8},
        {"name": "지훈", "score": 6},
        {"name": "서연", "score": 7},
        {"name": "현우", "score": 5},
        {"name": "유진", "score": 9},
        {"name": "도윤", "score": 4},
        {"name": "수빈", "score": 6},
        {"name": "태현", "score": 5},
        {"name": "하은", "score": 7},
        {"name": "준호", "score": 3},
    ]


def _default_poll() -> dict[str, Any]:
    return {
        "question": "오늘 저녁 뭐 먹을까요?",
        "options": [
            {"id": "o1", "label": "치킨", "votes": []},
            {"id": "o2", "label": "피자", "votes": []},
            {"id": "o3", "label": "삼겹살", "votes": []},
            {"id": "o4", "label": "마라탕", "votes": []},
        ],
    }


def _sanitize_items(raw_items: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_items, list):
        return _default_items()
    cleaned: list[dict[str, Any]] = []
    for idx, item in enumerate(raw_items[:24]):
        if not isinstance(item, dict):
            continue
        label = str(item.get("label", "")).strip()[:40]
        if not label:
            continue
        try:
            weight = int(item.get("weight", 1))
        except (TypeError, ValueError):
            weight = 1
        weight = max(1, min(5, weight))
        cleaned.append(
            {
                "id": str(item.get("id") or f"i{idx + 1}")[:24],
                "label": label,
                "weight": weight,
                "excluded": bool(item.get("excluded", False)),
            }
        )
    return cleaned if cleaned else _default_items()


def _sanitize_players(raw_players: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_players, list):
        return _default_players()
    cleaned: list[dict[str, Any]] = []
    for p in raw_players[:20]:
        if not isinstance(p, dict):
            continue
        name = str(p.get("name", "")).strip()[:24]
        if not name:
            continue
        try:
            score = float(p.get("score", 5))
        except (TypeError, ValueError):
            score = 5.0
        score = max(1.0, min(10.0, round(score, 1)))
        cleaned.append({"name": name, "score": score})
    return cleaned if len(cleaned) >= 2 else _default_players()


def _sanitize_poll(raw_poll: Any) -> dict[str, Any]:
    if not isinstance(raw_poll, dict):
        return _default_poll()
    question = str(raw_poll.get("question", "")).strip()[:100] or "오늘 뭐 할까요?"
    options_raw = raw_poll.get("options")
    options: list[dict[str, Any]] = []
    if isinstance(options_raw, list):
        for idx, opt in enumerate(options_raw[:10]):
            if not isinstance(opt, dict):
                continue
            label = str(opt.get("label", "")).strip()[:48]
            if not label:
                continue
            votes = opt.get("votes") if isinstance(opt.get("votes"), list) else []
            uniq_votes = list(dict.fromkeys(str(v)[:64] for v in votes if v))
            options.append(
                {
                    "id": str(opt.get("id") or f"o{idx + 1}")[:24],
                    "label": label,
                    "votes": uniq_votes,
                }
            )
    if len(options) < 2:
        return _default_poll()
    return {"question": question, "options": options}


def solve_teams(
    players: list[dict[str, Any]], team_count: int = 2, mode: str = "balanced"
) -> dict[str, Any]:
    cleaned = _sanitize_players(players)
    n = len(cleaned)
    k = max(2, min(4, int(team_count), n))
    mode = "random" if mode == "random" else "balanced"

    if mode == "random":
        shuffled = list(cleaned)
        _rng.shuffle(shuffled)
        buckets: list[list[dict[str, Any]]] = [[] for _ in range(k)]
        for i, p in enumerate(shuffled):
            buckets[i % k].append(p)
    elif k == 2 and n <= 16:
        half = n // 2
        total_sum = sum(p["score"] for p in cleaned)
        best_diff = float("inf")
        best_combos: list[tuple[int, ...]] = []
        indices = list(range(n))
        for combo in combinations(indices, half):
            s_a = sum(cleaned[i]["score"] for i in combo)
            diff = abs((total_sum - s_a) - s_a)
            if diff < best_diff - 1e-9:
                best_diff = diff
                best_combos = [combo]
            elif abs(diff - best_diff) <= 1e-9 and len(best_combos) < 64:
                best_combos.append(combo)
        chosen = set(_rng.choice(best_combos))
        buckets = [
            [cleaned[i] for i in range(n) if i in chosen],
            [cleaned[i] for i in range(n) if i not in chosen],
        ]
    else:
        # 200-restart randomized snake-draft + 2-opt pairwise swap refinement
        best_buckets: list[list[dict[str, Any]]] | None = None
        best_spread = float("inf")
        for _ in range(200):
            ordered = list(cleaned)
            _rng.shuffle(ordered)
            ordered.sort(key=lambda p: p["score"], reverse=True)
            cand: list[list[dict[str, Any]]] = [[] for _ in range(k)]
            for idx, p in enumerate(ordered):
                round_idx = idx // k
                slot = idx % k
                if round_idx % 2 == 1:
                    slot = k - 1 - slot
                cand[slot].append(p)

            totals = [sum(m["score"] for m in b) for b in cand]
            improved = True
            while improved:
                improved = False
                cur_spread = max(totals) - min(totals)
                for a in range(k):
                    for b in range(a + 1, k):
                        for ia in range(len(cand[a])):
                            for ib in range(len(cand[b])):
                                pa = cand[a][ia]["score"]
                                pb = cand[b][ib]["score"]
                                new_ta = totals[a] - pa + pb
                                new_tb = totals[b] - pb + pa
                                new_totals = list(totals)
                                new_totals[a] = new_ta
                                new_totals[b] = new_tb
                                new_spread = max(new_totals) - min(new_totals)
                                if new_spread < cur_spread - 1e-9:
                                    cand[a][ia], cand[b][ib] = cand[b][ib], cand[a][ia]
                                    totals = new_totals
                                    cur_spread = new_spread
                                    improved = True
            spread = max(totals) - min(totals)
            if spread < best_spread - 1e-9:
                best_spread = spread
                best_buckets = cand
                if best_spread <= 1e-9:
                    break
        buckets = best_buckets if best_buckets is not None else [[] for _ in range(k)]

    teams = []
    totals_out = []
    for idx, members in enumerate(buckets):
        t_sum = round(sum(m["score"] for m in members), 1)
        totals_out.append(t_sum)
        teams.append(
            {
                "name": TEAM_LABELS[idx] if idx < len(TEAM_LABELS) else f"{idx + 1}팀",
                "members": sorted(members, key=lambda m: -m["score"]),
                "total": t_sum,
            }
        )
    spread = round(max(totals_out) - min(totals_out), 2) if totals_out else 0.0
    return {"teams": teams, "spread": spread, "mode": mode}


def generate_ladder(
    players: list[str], outcomes: list[str], rows: int = 12
) -> dict[str, Any]:
    clean_p = [str(p).strip()[:16] for p in players if str(p).strip()][:12]
    clean_o = [str(o).strip()[:16] for o in outcomes if str(o).strip()][:12]
    if len(clean_p) < 2:
        clean_p = ["민수", "지훈", "서연", "현우"]
    n = len(clean_p)
    while len(clean_o) < n:
        clean_o.append("통과")
    clean_o = clean_o[:n]
    rows = max(6, min(18, int(rows)))

    rungs: list[list[int]] = []
    for _ in range(rows):
        row: list[int] = []
        c = 0
        while c < n - 1:
            if _rng.random() < 0.42:
                row.append(c)
                c += 2  # Prevent adjacent horizontal rungs on the same row
            else:
                c += 1
        rungs.append(row)

    # Guarantee every adjacent column pair has at least 1 rung for mixing
    present = {c for row in rungs for c in row}
    for c in range(n - 1):
        if c not in present:
            candidates = [
                r_idx
                for r_idx, row in enumerate(rungs)
                if (c - 1) not in row and (c + 1) not in row
            ]
            if candidates:
                rungs[_rng.choice(candidates)].append(c)

    for row in rungs:
        row.sort()

    # Exact bijection mapping[start_col] = end_col
    mapping: list[int] = []
    for start in range(n):
        col = start
        for row in rungs:
            if col in row:
                col += 1
            elif (col - 1) in row:
                col -= 1
        mapping.append(col)

    return {
        "players": clean_p,
        "outcomes": clean_o,
        "rows": rows,
        "rungs": rungs,
        "mapping": mapping,
        "revealed": [],
    }


def weighted_spin(items: list[dict[str, Any]]) -> dict[str, Any] | None:
    active = [item for item in items if not item.get("excluded") and item.get("weight", 1) > 0]
    if not active:
        return None
    total_w = sum(int(i["weight"]) for i in active)
    pick = secrets.randbelow(total_w)
    cum = 0
    winner_idx = 0
    for idx, item in enumerate(active):
        cum += int(item["weight"])
        if pick < cum:
            winner_idx = idx
            break

    # Angle math: wheel starts at 0 rad (pointer at top = -pi/2)
    # Slice span is 2*pi * (weight / total_w)
    two_pi = 6.283185307179586
    slice_start = 0.0
    for idx in range(winner_idx):
        slice_start += two_pi * (int(active[idx]["weight"]) / total_w)
    slice_span = two_pi * (int(active[winner_idx]["weight"]) / total_w)
    # Safe interior offset (20%..80% inside the winning slice)
    target_offset = slice_start + slice_span * (0.2 + 0.6 * _rng.random())
    turns = 5 + secrets.randbelow(3)  # 5, 6, or 7 full rotations
    target_angle = turns * two_pi + (two_pi - target_offset)

    winner = active[winner_idx]
    return {
        "winner_id": winner["id"],
        "winner_label": winner["label"],
        "target_angle": target_angle,
        "duration_ms": 4200,
        "spun_at": _kst_now_str(),
    }


def _create_room_state(payload: dict[str, Any] | None = None) -> dict[str, Any]:
    payload = payload or {}
    tab = payload.get("tab")
    if tab not in ("wheel", "ladder", "teams", "poll"):
        tab = "wheel"

    items = _sanitize_items(payload.get("items"))
    players_raw = payload.get("teams_players") or payload.get("players")
    team_players = _sanitize_players(players_raw)
    team_count = 2
    try:
        team_count = max(2, min(4, int(payload.get("team_count", 2))))
    except (TypeError, ValueError):
        team_count = 2

    ladder_in = payload.get("ladder")
    if isinstance(ladder_in, dict) and isinstance(ladder_in.get("players"), list):
        ladder = generate_ladder(
            ladder_in.get("players", []),
            ladder_in.get("outcomes", []),
            ladder_in.get("rows", 12),
        )
    else:
        ladder = generate_ladder(["민수", "지훈", "서연", "현우"], ["커피", "치킨", "면제", "설거지"], 12)

    poll = _sanitize_poll(payload.get("poll"))

    return {
        "tab": tab,
        "items": items,
        "auto_exclude": bool(payload.get("auto_exclude", False)),
        "last_spin": None,
        "ladder": ladder,
        "teams_players": team_players,
        "team_count": team_count,
        "teams_result": None,
        "poll": poll,
        "history": [],
        "updated_at": time.time(),
        "clients": [],  # list[dict(ws, nickname, client_id)]
    }


def _push_history(room: dict[str, Any], kind: str, summary: str) -> None:
    room["history"].insert(0, {"time": _kst_now_str(), "kind": kind, "summary": summary})
    room["history"] = room["history"][:MAX_HISTORY]


def serialize_room(code: str, room: dict[str, Any]) -> dict[str, Any]:
    participants = [
        {"nickname": c["nickname"], "client_id": c["client_id"]}
        for c in room["clients"]
    ]
    return {
        "code": code,
        "tab": room["tab"],
        "items": room["items"],
        "auto_exclude": room["auto_exclude"],
        "last_spin": room["last_spin"],
        "ladder": room["ladder"],
        "teams_players": room["teams_players"],
        "team_count": room["team_count"],
        "teams_result": room["teams_result"],
        "poll": room["poll"],
        "history": room["history"],
        "participants": participants,
    }


async def broadcast(code: str, message: dict[str, Any]) -> None:
    room = rooms.get(code)
    if not room:
        return
    dead: list[dict[str, Any]] = []
    for client in list(room["clients"]):
        try:
            await client["ws"].send_json(message)
        except Exception:
            dead.append(client)
    for d in dead:
        if d in room["clients"]:
            room["clients"].remove(d)


class CreateRoomBody(BaseModel):
    tab: str | None = None
    items: list[Any] | None = None
    auto_exclude: bool | None = None
    ladder: dict[str, Any] | None = None
    teams_players: list[Any] | None = None
    team_count: int | None = None
    poll: dict[str, Any] | None = None


class SolveTeamsBody(BaseModel):
    players: list[dict[str, Any]]
    team_count: int = 2
    mode: str = "balanced"


class GenerateLadderBody(BaseModel):
    players: list[str]
    outcomes: list[str]
    rows: int = 12


@app.get("/api/health")
def health():
    _prune_rooms()
    return {"status": "ok", "rooms": len(rooms)}


@app.post("/api/rooms")
def create_room(body: CreateRoomBody | None = None):
    _prune_rooms()
    code = _new_code()
    room = _create_room_state(body.model_dump() if body else None)
    rooms[code] = room
    return {"code": code, "state": serialize_room(code, room)}


@app.get("/api/rooms/{code}")
def get_room_info(code: str):
    _prune_rooms()
    code = code.strip().upper()
    room = rooms.get(code)
    if not room:
        raise HTTPException(status_code=404, detail="방을 찾을 수 없습니다.")
    return {"code": code, "participants": len(room["clients"])}


@app.post("/api/teams/solve")
def api_solve_teams(body: SolveTeamsBody):
    return solve_teams(body.players, body.team_count, body.mode)


@app.post("/api/ladder/generate")
def api_generate_ladder(body: GenerateLadderBody):
    return generate_ladder(body.players, body.outcomes, body.rows)


@app.websocket("/ws/{code}")
async def room_ws(websocket: WebSocket, code: str):
    code = code.strip().upper()
    room = rooms.get(code)
    if not room:
        await websocket.close(code=4404, reason="Room not found")
        return

    await websocket.accept()
    client_entry: dict[str, Any] = {
        "ws": websocket,
        "nickname": "게스트",
        "client_id": secrets.token_hex(6),
    }
    room["clients"].append(client_entry)
    room["updated_at"] = time.time()

    try:
        await websocket.send_json({"type": "state", "state": serialize_room(code, room)})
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
                    client_entry["nickname"] = nick
                if cid:
                    client_entry["client_id"] = cid
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "set_tab":
                tab = msg.get("tab")
                if tab in ("wheel", "ladder", "teams", "poll"):
                    room["tab"] = tab
                    await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "wheel_update":
                room["items"] = _sanitize_items(msg.get("items"))
                if "auto_exclude" in msg:
                    room["auto_exclude"] = bool(msg.get("auto_exclude"))
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "wheel_spin":
                spin = weighted_spin(room["items"])
                if spin:
                    room["last_spin"] = spin
                    if room["auto_exclude"]:
                        for item in room["items"]:
                            if item["id"] == spin["winner_id"]:
                                item["excluded"] = True
                                break
                    _push_history(room, "룰렛", f"{spin['winner_label']} 당첨")
                    await broadcast(
                        code,
                        {
                            "type": "wheel_spin",
                            "spin": spin,
                            "state": serialize_room(code, room),
                        },
                    )

            elif mtype == "wheel_reset_excluded":
                for item in room["items"]:
                    item["excluded"] = False
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "ladder_generate":
                players = msg.get("players") or room["ladder"]["players"]
                outcomes = msg.get("outcomes") or room["ladder"]["outcomes"]
                rows = msg.get("rows", 12)
                room["ladder"] = generate_ladder(players, outcomes, rows)
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "ladder_reveal":
                col = msg.get("col")
                if col == "all":
                    n = len(room["ladder"]["players"])
                    room["ladder"]["revealed"] = list(range(n))
                    pairs = [
                        f"{room['ladder']['players'][i]}→{room['ladder']['outcomes'][room['ladder']['mapping'][i]]}"
                        for i in range(n)
                    ]
                    _push_history(room, "사다리", " · ".join(pairs[:6]) + (" ..." if n > 6 else ""))
                elif isinstance(col, int) and 0 <= col < len(room["ladder"]["players"]):
                    if col not in room["ladder"]["revealed"]:
                        room["ladder"]["revealed"].append(col)
                        out_idx = room["ladder"]["mapping"][col]
                        _push_history(
                            room,
                            "사다리",
                            f"{room['ladder']['players'][col]} → {room['ladder']['outcomes'][out_idx]}",
                        )
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "teams_update":
                if "players" in msg:
                    room["teams_players"] = _sanitize_players(msg.get("players"))
                if "team_count" in msg:
                    try:
                        room["team_count"] = max(2, min(4, int(msg.get("team_count", 2))))
                    except (TypeError, ValueError):
                        pass
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "teams_solve":
                if "players" in msg:
                    room["teams_players"] = _sanitize_players(msg.get("players"))
                if "team_count" in msg:
                    try:
                        room["team_count"] = max(2, min(4, int(msg.get("team_count", 2))))
                    except (TypeError, ValueError):
                        pass
                mode = "random" if msg.get("mode") == "random" else "balanced"
                res = solve_teams(room["teams_players"], room["team_count"], mode)
                room["teams_result"] = res
                summary = " vs ".join(f"{t['name']}({t['total']})" for t in res["teams"])
                _push_history(room, "팀밸런스", f"{summary} · 편차 {res['spread']}")
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "poll_update":
                room["poll"] = _sanitize_poll(msg.get("poll"))
                await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

            elif mtype == "poll_vote":
                option_id = str(msg.get("option_id", ""))
                voter = client_entry["client_id"]
                matched = False
                for opt in room["poll"]["options"]:
                    if opt["id"] == option_id:
                        matched = True
                        break
                if matched:
                    for opt in room["poll"]["options"]:
                        if voter in opt["votes"] and opt["id"] != option_id:
                            opt["votes"].remove(voter)
                    for opt in room["poll"]["options"]:
                        if opt["id"] == option_id:
                            if voter in opt["votes"]:
                                opt["votes"].remove(voter)
                            else:
                                opt["votes"].append(voter)
                    await broadcast(code, {"type": "state", "state": serialize_room(code, room)})

    except WebSocketDisconnect:
        pass
    finally:
        if client_entry in room["clients"]:
            room["clients"].remove(client_entry)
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
