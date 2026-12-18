import os
import re
import time
import uuid
import asyncio
from typing import Optional, Dict, Any, List
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, HTTPException, status
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from room_manager import room_manager, RoomMember, VideoItem

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")

# Sample curated playlists for instant testing
CURATED_VIDEOS = [
    {
        "videoId": "jfKfPfyJRdk",
        "title": "lofi hip hop radio 📚 - beats to relax/study to",
        "channel": "Lofi Girl",
        "thumbnail": "https://img.youtube.com/vi/jfKfPfyJRdk/hqdefault.jpg",
        "duration": 0,
        "category": "Lo-Fi Beats"
    },
    {
        "videoId": "2S24X0PAUr8",
        "title": "NewJeans (뉴진스) 'Supernatural' Official MV",
        "channel": "HYBE LABELS",
        "thumbnail": "https://img.youtube.com/vi/2S24X0PAUr8/hqdefault.jpg",
        "duration": 210,
        "category": "K-POP"
    },
    {
        "videoId": "mNEUkkoUoIA",
        "title": "aespa 에스파 'Supernova' MV",
        "channel": "SMTOWN",
        "thumbnail": "https://img.youtube.com/vi/mNEUkkoUoIA/hqdefault.jpg",
        "duration": 195,
        "category": "K-POP"
    },
    {
        "videoId": "fJ9rUzIMcZQ",
        "title": "Queen – Bohemian Rhapsody (Official Video Remastered)",
        "channel": "Queen Official",
        "thumbnail": "https://img.youtube.com/vi/fJ9rUzIMcZQ/hqdefault.jpg",
        "duration": 360,
        "category": "Pop / Rock"
    },
    {
        "videoId": "dQw4w9WgXcQ",
        "title": "Rick Astley - Never Gonna Give You Up (Official Music Video)",
        "channel": "Rick Astley",
        "thumbnail": "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
        "duration": 213,
        "category": "Meme Classics"
    }
]

# Background task for room cleanup
async def room_cleanup_task():
    while True:
        try:
            await asyncio.sleep(300)
            await room_manager.cleanup_empty_rooms()
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"[Cleanup Error] {e}")

@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(room_cleanup_task())
    yield
    task.cancel()

app = FastAPI(
    title="YouTube Synk Watch Party API",
    description="Real-time YouTube Watch Together & Synchronized Playback Service",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Helper function to extract YouTube Video ID
def extract_youtube_video_id(url_or_id: str) -> Optional[str]:
    clean_input = url_or_id.strip()
    if not clean_input:
        return None

    # Already an 11-char alphanumeric ID
    if re.match(r'^[a-zA-Z0-9_-]{11}$', clean_input):
        return clean_input

    # Regex patterns for standard, share, shorts, embed URLs
    patterns = [
        r'(?:v=|\/)([0-9A-Za-z_-]{11}).*',
        r'youtu\.be\/([0-9A-Za-z_-]{11})',
        r'youtube\.com\/embed\/([0-9A-Za-z_-]{11})',
        r'youtube\.com\/shorts\/([0-9A-Za-z_-]{11})',
        r'youtube\.com\/live\/([0-9A-Za-z_-]{11})',
        r'youtube\.com\/v\/([0-9A-Za-z_-]{11})',
    ]

    for p in patterns:
        match = re.search(p, clean_input)
        if match:
            return match.group(1)

    return None

# Request Models
class CreateRoomRequest(BaseModel):
    roomName: str = ""
    password: Optional[str] = None
    initialVideoUrl: Optional[str] = None

class VideoMetaRequest(BaseModel):
    urlOrId: str

# API Routes
@app.get("/api/rooms")
@app.get("/youtubesynk/api/rooms")
async def list_rooms():
    return {"rooms": room_manager.get_public_rooms_summary()}

@app.post("/api/rooms")
@app.post("/youtubesynk/api/rooms")
async def create_room(req: CreateRoomRequest):
    room_id = uuid.uuid4().hex[:8]
    room_name = req.roomName.strip() or f"Watch Party #{room_id}"
    room = await room_manager.get_or_create_room(room_id, room_name, req.password)

    # If initial video provided, load it
    if req.initialVideoUrl:
        vid_id = extract_youtube_video_id(req.initialVideoUrl)
        if vid_id:
            info = await fetch_youtube_oembed(vid_id)
            initial_video = VideoItem(
                video_id=vid_id,
                title=info.get("title", f"YouTube Video ({vid_id})"),
                channel=info.get("channel", "YouTube"),
                thumbnail=info.get("thumbnail", f"https://img.youtube.com/vi/{vid_id}/hqdefault.jpg"),
                duration=0,
                added_by="Room Creator"
            )
            room.play_video(initial_video)
            room.playback_state = "paused"

    return {"roomId": room_id, "roomName": room.room_name}

@app.get("/api/rooms/{room_id}")
@app.get("/youtubesynk/api/rooms/{room_id}")
async def get_room_info(room_id: str):
    room = room_manager.get_room(room_id)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return {
        "roomId": room.room_id,
        "roomName": room.room_name,
        "hasPassword": bool(room.password),
        "memberCount": len(room.members),
        "playbackState": room.playback_state,
        "currentVideo": room.current_video.to_dict() if room.current_video else None
    }

@app.get("/api/curated")
@app.get("/youtubesynk/api/curated")
async def get_curated_videos():
    return {"curated": CURATED_VIDEOS}

async def fetch_youtube_oembed(video_id: str) -> Dict[str, Any]:
    url = f"https://www.youtube.com/watch?v={video_id}"
    oembed_url = f"https://www.youtube.com/oembed?url={url}&format=json"
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(oembed_url)
            if resp.status_code == 200:
                data = resp.json()
                return {
                    "videoId": video_id,
                    "title": data.get("title", f"YouTube Video ({video_id})"),
                    "channel": data.get("author_name", "YouTube Channel"),
                    "thumbnail": data.get("thumbnail_url", f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg")
                }
    except Exception as e:
        print(f"[oEmbed Error] {e}")

    return {
        "videoId": video_id,
        "title": f"YouTube Video ({video_id})",
        "channel": "YouTube",
        "thumbnail": f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg"
    }

@app.get("/api/youtube/info")
@app.get("/youtubesynk/api/youtube/info")
async def get_video_info(query: str = Query(..., description="YouTube URL or Video ID")):
    video_id = extract_youtube_video_id(query)
    if not video_id:
        raise HTTPException(status_code=400, detail="Invalid YouTube URL or Video ID")

    info = await fetch_youtube_oembed(video_id)
    return info

# WebSocket Handler
async def handle_websocket_connection(websocket: WebSocket, room_id: str):
    await websocket.accept()

    current_member: Optional[RoomMember] = None
    current_room: Optional[Room] = None

    try:
        # Initial message should be join
        init_data = await websocket.receive_json()
        if init_data.get("type") != "join":
            await websocket.send_json({"type": "error", "message": "Expected join message"})
            await websocket.close()
            return

        user_id = init_data.get("userId") or uuid.uuid4().hex[:8]
        nickname = (init_data.get("nickname") or "Guest").strip()[:16]
        avatar_color = init_data.get("avatarColor") or "#38bdf8"
        password = init_data.get("password")
        room_name = init_data.get("roomName") or ""

        current_room = await room_manager.get_or_create_room(room_id, room_name)

        # Check password if configured
        if current_room.password and current_room.password != password:
            await websocket.send_json({"type": "error", "message": "Incorrect room password"})
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

        # Add member
        current_member = RoomMember(user_id=user_id, nickname=nickname, avatar_color=avatar_color, ws=websocket)
        current_room.add_member(current_member)

        # Send initial full state to joining user
        state = current_room.to_state_dict()
        state["selfUserId"] = user_id
        state["isHost"] = (current_room.host_id == user_id)
        await websocket.send_json({
            "type": "init_state",
            "state": state
        })

        # Broadcast member joined to others
        await room_manager.broadcast_to_room(
            room_id,
            {
                "type": "user_joined",
                "member": current_member.to_dict(is_host=(current_room.host_id == user_id)),
                "memberCount": len(current_room.members),
                "systemMessage": f"✨ {nickname} 님이 파티에 참여했습니다."
            },
            exclude_user_id=user_id
        )

        # Message loop
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "ping":
                await websocket.send_json({"type": "pong", "serverTimestamp": time.time()})
                continue

            if msg_type == "sync_request":
                await websocket.send_json({
                    "type": "sync_response",
                    "currentTime": current_room.get_calculated_current_time(),
                    "playbackState": current_room.playback_state,
                    "playbackRate": current_room.playback_rate,
                    "serverTimestamp": time.time(),
                    "currentVideo": current_room.current_video.to_dict() if current_room.current_video else None
                })
                continue

            # Permission check for controls if Host Only mode is on
            is_host = (current_room.host_id == user_id)
            if current_room.host_only_control and not is_host:
                if msg_type in ["playback_change", "seek", "rate_change", "change_video", "play_next", "play_queue_index"]:
                    await websocket.send_json({
                        "type": "toast",
                        "level": "warning",
                        "message": "방장이 '방장 전용 제어 모드'를 켰습니다."
                    })
                    continue

            # Handle Actions
            if msg_type == "playback_change":
                state_val = data.get("state") # "playing", "paused"
                curr_t = float(data.get("currentTime", 0.0))
                rate_val = float(data.get("playbackRate", 1.0))
                
                current_room.set_playback(state=state_val, current_time=curr_t, playback_rate=rate_val)
                
                action_text = "재생" if state_val == "playing" else "일시정지"
                mins = int(curr_t // 60)
                secs = int(curr_t % 60)

                await room_manager.broadcast_to_room(
                    room_id,
                    {
                        "type": "playback_updated",
                        "playbackState": current_room.playback_state,
                        "currentTime": curr_t,
                        "playbackRate": current_room.playback_rate,
                        "serverTimestamp": time.time(),
                        "triggerBy": nickname,
                        "systemMessage": f"⏯️ {nickname} 님이 영상을 {action_text}했습니다. ({mins:02d}:{secs:02d})"
                    }
                )

            elif msg_type == "seek":
                curr_t = float(data.get("currentTime", 0.0))
                current_room.set_playback(current_time=curr_t)
                mins = int(curr_t // 60)
                secs = int(curr_t % 60)

                await room_manager.broadcast_to_room(
                    room_id,
                    {
                        "type": "seek_updated",
                        "playbackState": current_room.playback_state,
                        "currentTime": curr_t,
                        "serverTimestamp": time.time(),
                        "triggerBy": nickname,
                        "systemMessage": f"⏩ {nickname} 님이 {mins:02d}:{secs:02d} 지점으로 이동했습니다."
                    }
                )

            elif msg_type == "rate_change":
                rate_val = float(data.get("playbackRate", 1.0))
                current_room.set_playback(playback_rate=rate_val)
                await room_manager.broadcast_to_room(
                    room_id,
                    {
                        "type": "rate_updated",
                        "playbackRate": current_room.playback_rate,
                        "currentTime": current_room.get_calculated_current_time(),
                        "serverTimestamp": time.time(),
                        "systemMessage": f"⚡ {nickname} 님이 재생 배속을 {rate_val}x 로 변경했습니다."
                    }
                )

            elif msg_type == "change_video":
                v_data = data.get("video")
                if v_data and v_data.get("videoId"):
                    new_video = VideoItem(
                        video_id=v_data["videoId"],
                        title=v_data.get("title", "YouTube Video"),
                        channel=v_data.get("channel", ""),
                        thumbnail=v_data.get("thumbnail", ""),
                        duration=int(v_data.get("duration", 0)),
                        added_by=nickname
                    )
                    current_room.play_video(new_video)
                    await room_manager.broadcast_to_room(
                        room_id,
                        {
                            "type": "video_changed",
                            "video": new_video.to_dict(),
                            "playbackState": "playing",
                            "currentTime": 0.0,
                            "serverTimestamp": time.time(),
                            "systemMessage": f"🎬 {nickname} 님이 새 영상을 재생했습니다: {new_video.title}"
                        }
                    )

            elif msg_type == "add_queue":
                v_data = data.get("video")
                if v_data and v_data.get("videoId"):
                    queued_video = VideoItem(
                        video_id=v_data["videoId"],
                        title=v_data.get("title", "YouTube Video"),
                        channel=v_data.get("channel", ""),
                        thumbnail=v_data.get("thumbnail", ""),
                        duration=int(v_data.get("duration", 0)),
                        added_by=nickname
                    )

                    # If no video is currently playing, start it right away!
                    if not current_room.current_video:
                        current_room.play_video(queued_video)
                        await room_manager.broadcast_to_room(
                            room_id,
                            {
                                "type": "video_changed",
                                "video": queued_video.to_dict(),
                                "playbackState": "playing",
                                "currentTime": 0.0,
                                "serverTimestamp": time.time(),
                                "systemMessage": f"🎬 {nickname} 님이 새 영상을 재생했습니다: {queued_video.title}"
                            }
                        )
                    else:
                        current_room.playlist.append(queued_video)
                        await room_manager.broadcast_to_room(
                            room_id,
                            {
                                "type": "queue_updated",
                                "playlist": [v.to_dict() for v in current_room.playlist],
                                "systemMessage": f"➕ {nickname} 님이 대기열에 영상을 추가했습니다: {queued_video.title}"
                            }
                        )

            elif msg_type == "remove_queue":
                idx = int(data.get("index", -1))
                if 0 <= idx < len(current_room.playlist):
                    removed = current_room.playlist.pop(idx)
                    await room_manager.broadcast_to_room(
                        room_id,
                        {
                            "type": "queue_updated",
                            "playlist": [v.to_dict() for v in current_room.playlist],
                            "systemMessage": f"🗑️ {nickname} 님이 대기열에서 '{removed.title}' 영상을 삭제했습니다."
                        }
                    )

            elif msg_type == "reorder_queue":
                from_idx = int(data.get("fromIndex", -1))
                to_idx = int(data.get("toIndex", -1))
                if 0 <= from_idx < len(current_room.playlist) and 0 <= to_idx < len(current_room.playlist):
                    item = current_room.playlist.pop(from_idx)
                    current_room.playlist.insert(to_idx, item)
                    await room_manager.broadcast_to_room(
                        room_id,
                        {
                            "type": "queue_updated",
                            "playlist": [v.to_dict() for v in current_room.playlist]
                        }
                    )

            elif msg_type == "play_next":
                next_vid = current_room.play_next()
                if next_vid:
                    await room_manager.broadcast_to_room(
                        room_id,
                        {
                            "type": "video_changed",
                            "video": next_vid.to_dict(),
                            "playbackState": "playing",
                            "currentTime": 0.0,
                            "playlist": [v.to_dict() for v in current_room.playlist],
                            "serverTimestamp": time.time(),
                            "systemMessage": f"⏭️ 다음 영상 재생: {next_vid.title}"
                        }
                    )
                else:
                    await room_manager.broadcast_to_room(
                        room_id,
                        {
                            "type": "playback_updated",
                            "playbackState": "ended",
                            "currentTime": 0.0,
                            "playlist": [],
                            "systemMessage": "🏁 대기열의 모든 영상 재생이 끝났습니다."
                        }
                    )

            elif msg_type == "play_queue_index":
                idx = int(data.get("index", -1))
                if 0 <= idx < len(current_room.playlist):
                    picked_vid = current_room.playlist.pop(idx)
                    current_room.play_video(picked_vid)
                    await room_manager.broadcast_to_room(
                        room_id,
                        {
                            "type": "video_changed",
                            "video": picked_vid.to_dict(),
                            "playbackState": "playing",
                            "currentTime": 0.0,
                            "playlist": [v.to_dict() for v in current_room.playlist],
                            "serverTimestamp": time.time(),
                            "systemMessage": f"🎬 {nickname} 님이 대기열에서 영상을 선택 재생했습니다: {picked_vid.title}"
                        }
                    )

            elif msg_type == "toggle_host_only":
                if is_host:
                    current_room.host_only_control = bool(data.get("hostOnlyControl", False))
                    status_str = "활성화 (방장만 조작 가능)" if current_room.host_only_control else "비활성화 (모두 조작 가능)"
                    await room_manager.broadcast_to_room(
                        room_id,
                        {
                            "type": "host_only_toggled",
                            "hostOnlyControl": current_room.host_only_control,
                            "systemMessage": f"🔒 방장이 '방장 전용 제어'를 {status_str}했습니다."
                        }
                    )

            elif msg_type == "chat":
                text = (data.get("text") or "").strip()
                if text:
                    await room_manager.broadcast_to_room(
                        room_id,
                        {
                            "type": "chat_message",
                            "userId": user_id,
                            "nickname": nickname,
                            "avatarColor": avatar_color,
                            "isHost": is_host,
                            "text": text[:300],
                            "timestamp": time.strftime("%H:%M")
                        }
                    )

            elif msg_type == "reaction":
                emoji = (data.get("emoji") or "❤️")[:4]
                await room_manager.broadcast_to_room(
                    room_id,
                    {
                        "type": "reaction_burst",
                        "userId": user_id,
                        "nickname": nickname,
                        "emoji": emoji
                    }
                )

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[WebSocket Error] {e}")
    finally:
        if current_room and current_member:
            prev_host_id = current_room.host_id
            current_room.remove_member(current_member.user_id)
            new_host_id = current_room.host_id

            await room_manager.broadcast_to_room(
                room_id,
                {
                    "type": "user_left",
                    "userId": current_member.user_id,
                    "nickname": current_member.nickname,
                    "memberCount": len(current_room.members),
                    "newHostId": new_host_id,
                    "systemMessage": f"👋 {current_member.nickname} 님이 파티를 떠났습니다."
                }
            )

# Register WebSocket endpoints for both root and subpath
@app.websocket("/ws/{room_id}")
async def ws_endpoint_root(websocket: WebSocket, room_id: str):
    await handle_websocket_connection(websocket, room_id)

@app.websocket("/youtubesynk/ws/{room_id}")
async def ws_endpoint_subpath(websocket: WebSocket, room_id: str):
    await handle_websocket_connection(websocket, room_id)

# Static file serving
if not os.path.exists(STATIC_DIR):
    os.makedirs(STATIC_DIR, exist_ok=True)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
app.mount("/youtubesynk/static", StaticFiles(directory=STATIC_DIR), name="youtubesynk_static")

@app.get("/", response_class=FileResponse)
@app.get("/index.html", response_class=FileResponse)
@app.get("/youtubesynk", response_class=FileResponse)
@app.get("/youtubesynk/", response_class=FileResponse)
@app.get("/youtubesynk/index.html", response_class=FileResponse)
async def serve_index():
    index_file = os.path.join(STATIC_DIR, "index.html")
    if os.path.exists(index_file):
        return FileResponse(
            index_file,
            headers={
                "Cache-Control": "no-cache, no-store, must-revalidate",
                "Pragma": "no-cache",
                "Expires": "0"
            }
        )
    return HTMLResponse("<h1>YouTube Synk - Loading...</h1>")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8008, reload=True)
