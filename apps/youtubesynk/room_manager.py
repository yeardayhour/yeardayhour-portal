import time
import asyncio
from typing import Dict, List, Optional, Any
from fastapi import WebSocket

class RoomMember:
    def __init__(self, user_id: str, nickname: str, avatar_color: str, ws: WebSocket):
        self.user_id = user_id
        self.nickname = nickname
        self.avatar_color = avatar_color
        self.ws = ws
        self.joined_at = time.time()

    def to_dict(self, is_host: bool = False) -> Dict[str, Any]:
        return {
            "userId": self.user_id,
            "nickname": self.nickname,
            "avatarColor": self.avatar_color,
            "isHost": is_host,
            "joinedAt": self.joined_at
        }


class VideoItem:
    def __init__(self, video_id: str, title: str, channel: str = "", thumbnail: str = "", duration: int = 0, added_by: str = ""):
        self.video_id = video_id
        self.title = title
        self.channel = channel
        self.thumbnail = thumbnail or f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg"
        self.duration = duration
        self.added_by = added_by
        self.added_at = time.time()

    def to_dict(self) -> Dict[str, Any]:
        return {
            "videoId": self.video_id,
            "title": self.title,
            "channel": self.channel,
            "thumbnail": self.thumbnail,
            "duration": self.duration,
            "addedBy": self.added_by,
            "addedAt": self.added_at
        }


class Room:
    def __init__(self, room_id: str, room_name: str, password: Optional[str] = None):
        self.room_id = room_id
        self.room_name = room_name
        self.password = password
        self.host_id: Optional[str] = None
        self.host_only_control: bool = False
        
        # Playback State
        self.current_video: Optional[VideoItem] = None
        self.playback_state: str = "paused"  # "playing", "paused", "ended", "buffering"
        self.current_time: float = 0.0
        self.playback_rate: float = 1.0
        self.last_state_change: float = time.time()

        # Playlist & Members
        self.playlist: List[VideoItem] = []
        self.history: List[VideoItem] = []
        self.members: Dict[str, RoomMember] = {}
        self.created_at: float = time.time()
        self.last_active_at: float = time.time()

    def get_calculated_current_time(self) -> float:
        if self.playback_state == "playing":
            elapsed = (time.time() - self.last_state_change) * self.playback_rate
            return max(0.0, self.current_time + elapsed)
        return self.current_time

    def set_playback(self, state: Optional[str] = None, current_time: Optional[float] = None, playback_rate: Optional[float] = None):
        if state is not None:
            # If transitioning to playing or pausing, calculate and anchor current time
            if current_time is None:
                self.current_time = self.get_calculated_current_time()
            else:
                self.current_time = max(0.0, current_time)
            self.playback_state = state
            self.last_state_change = time.time()
        elif current_time is not None:
            self.current_time = max(0.0, current_time)
            self.last_state_change = time.time()

        if playback_rate is not None:
            # Anchor current time before changing rate
            self.current_time = self.get_calculated_current_time()
            self.playback_rate = max(0.25, min(4.0, float(playback_rate)))
            self.last_state_change = time.time()

        self.last_active_at = time.time()

    def add_member(self, member: RoomMember):
        self.members[member.user_id] = member
        if self.host_id is None:
            self.host_id = member.user_id
        self.last_active_at = time.time()

    def remove_member(self, user_id: str) -> Optional[RoomMember]:
        member = self.members.pop(user_id, None)
        if member and self.host_id == user_id:
            # Transfer host to next oldest connected member
            if self.members:
                next_host = min(self.members.values(), key=lambda m: m.joined_at)
                self.host_id = next_host.user_id
            else:
                self.host_id = None
        self.last_active_at = time.time()
        return member

    def play_video(self, video: VideoItem):
        if self.current_video:
            self.history.insert(0, self.current_video)
            if len(self.history) > 30:
                self.history.pop()
        self.current_video = video
        self.current_time = 0.0
        self.playback_state = "playing"
        self.last_state_change = time.time()
        self.last_active_at = time.time()

    def play_next(self) -> Optional[VideoItem]:
        if self.playlist:
            next_video = self.playlist.pop(0)
            self.play_video(next_video)
            return next_video
        else:
            self.playback_state = "ended"
            self.last_active_at = time.time()
            return None

    def to_state_dict(self) -> Dict[str, Any]:
        return {
            "roomId": self.room_id,
            "roomName": self.room_name,
            "hasPassword": bool(self.password),
            "hostId": self.host_id,
            "hostOnlyControl": self.host_only_control,
            "currentVideo": self.current_video.to_dict() if self.current_video else None,
            "playbackState": self.playback_state,
            "currentTime": self.get_calculated_current_time(),
            "playbackRate": self.playback_rate,
            "serverTimestamp": time.time(),
            "playlist": [v.to_dict() for v in self.playlist],
            "members": [m.to_dict(is_host=(m.user_id == self.host_id)) for m in self.members.values()],
            "memberCount": len(self.members)
        }


class RoomManager:
    def __init__(self):
        self.rooms: Dict[str, Room] = {}
        self._lock = asyncio.Lock()

    def get_room(self, room_id: str) -> Optional[Room]:
        return self.rooms.get(room_id)

    async def get_or_create_room(self, room_id: str, room_name: str = "", password: Optional[str] = None) -> Room:
        async with self._lock:
            if room_id not in self.rooms:
                display_name = room_name.strip() or f"Watch Party #{room_id}"
                self.rooms[room_id] = Room(room_id=room_id, room_name=display_name, password=password)
            return self.rooms[room_id]

    async def broadcast_to_room(self, room_id: str, message: Dict[str, Any], exclude_user_id: Optional[str] = None):
        room = self.get_room(room_id)
        if not room:
            return

        dead_members = []
        for user_id, member in list(room.members.items()):
            if exclude_user_id and user_id == exclude_user_id:
                continue
            try:
                await member.ws.send_json(message)
            except Exception:
                dead_members.append(user_id)

        # Clean up any dead connections
        for user_id in dead_members:
            room.remove_member(user_id)

    def get_public_rooms_summary(self) -> List[Dict[str, Any]]:
        summary = []
        for r in self.rooms.values():
            if len(r.members) > 0 or (time.time() - r.last_active_at < 300):
                summary.append({
                    "roomId": r.room_id,
                    "roomName": r.room_name,
                    "memberCount": len(r.members),
                    "hasPassword": bool(r.password),
                    "currentVideoTitle": r.current_video.title if r.current_video else None,
                    "currentVideoThumbnail": r.current_video.thumbnail if r.current_video else None,
                    "playbackState": r.playback_state,
                    "createdAt": r.created_at
                })
        return summary

    async def cleanup_empty_rooms(self):
        async with self._lock:
            now = time.time()
            to_delete = [
                r_id for r_id, r in self.rooms.items()
                if len(r.members) == 0 and (now - r.last_active_at > 900)  # 15 minutes of inactivity
            ]
            for r_id in to_delete:
                del self.rooms[r_id]

room_manager = RoomManager()
