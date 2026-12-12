import sys
import asyncio
import json
import httpx
import websockets

sys.stdout.reconfigure(encoding='utf-8')


BASE_URL = "http://127.0.0.1:8008"
WS_URL = "ws://127.0.0.1:8008"

async def test_all():
    print("=== 1. Testing REST Endpoints ===")
    async with httpx.AsyncClient(base_url=BASE_URL) as client:
        # Test root & subpath
        r = await client.get("/")
        assert r.status_code == 200, f"Root failed: {r.status_code}"
        assert "YouTube Synk" in r.text
        print(" [PASS] GET / (Root HTML)")

        r_sub = await client.get("/youtubesynk/")
        assert r_sub.status_code == 200, f"Subpath failed: {r_sub.status_code}"
        assert "YouTube Synk" in r_sub.text
        print(" [PASS] GET /youtubesynk/ (Subpath HTML)")

        # Test curated
        r_curated = await client.get("/api/curated")
        assert r_curated.status_code == 200
        curated_data = r_curated.json()
        assert len(curated_data.get("curated", [])) > 0
        print(f" [PASS] GET /api/curated ({len(curated_data['curated'])} videos found)")

        # Test YouTube oEmbed Info
        r_info = await client.get("/api/youtube/info?query=dQw4w9WgXcQ")
        assert r_info.status_code == 200
        info_data = r_info.json()
        assert info_data.get("videoId") == "dQw4w9WgXcQ"
        print(f" [PASS] GET /api/youtube/info (Title: {info_data.get('title')})")

        # Test Room Creation
        r_room = await client.post("/api/rooms", json={"roomName": "테스트 파티룸 🍿", "initialVideoUrl": "dQw4w9WgXcQ"})
        assert r_room.status_code == 200
        room_data = r_room.json()
        room_id = room_data.get("roomId")
        assert room_id is not None
        print(f" [PASS] POST /api/rooms (Created Room ID: #{room_id})")

        # Test Room Info
        r_room_info = await client.get(f"/api/rooms/{room_id}")
        assert r_room_info.status_code == 200
        print(f" [PASS] GET /api/rooms/{room_id} (Room Name: {r_room_info.json().get('roomName')})")

    print("\n=== 2. Testing Real-time WebSockets & Multi-Client Synchronization ===")
    host_ws_uri = f"{WS_URL}/ws/{room_id}"
    guest_ws_uri = f"{WS_URL}/ws/{room_id}"

    async with websockets.connect(host_ws_uri) as ws_host, websockets.connect(guest_ws_uri) as ws_guest:
        # Join Host
        await ws_host.send(json.dumps({
            "type": "join",
            "userId": "user_host",
            "nickname": "방장철수",
            "avatarColor": "#f43f5e"
        }))
        init_host = json.loads(await ws_host.recv())
        assert init_host.get("type") == "init_state"
        assert init_host["state"]["isHost"] is True
        print(" [PASS] Host connected and initialized as room HOST")

        # Join Guest
        await ws_guest.send(json.dumps({
            "type": "join",
            "userId": "user_guest",
            "nickname": "게스트영희",
            "avatarColor": "#38bdf8"
        }))
        init_guest = json.loads(await ws_guest.recv())
        assert init_guest.get("type") == "init_state"
        assert init_guest["state"]["isHost"] is False
        print(" [PASS] Guest connected and initialized as room GUEST")

        # Host receives user_joined notification
        user_joined_msg = json.loads(await ws_host.recv())
        assert user_joined_msg.get("type") == "user_joined"
        print(f" [PASS] Host received user join broadcast: {user_joined_msg.get('systemMessage')}")

        # Test Chat message from Guest
        await ws_guest.send(json.dumps({
            "type": "chat",
            "text": "안녕하세요 방장님! 싱크 테스트 중입니다."
        }))

        chat_on_host = json.loads(await ws_host.recv())
        chat_on_guest = json.loads(await ws_guest.recv())
        assert chat_on_host.get("type") == "chat_message"
        assert chat_on_host.get("text") == "안녕하세요 방장님! 싱크 테스트 중입니다."
        print(" [PASS] Live Chat broadcast verified across both clients")

        # Test Playback Change from Host (Play at 00:15)
        await ws_host.send(json.dumps({
            "type": "playback_change",
            "state": "playing",
            "currentTime": 15.0,
            "playbackRate": 1.0
        }))

        pb_on_host = json.loads(await ws_host.recv())
        pb_on_guest = json.loads(await ws_guest.recv())
        assert pb_on_guest.get("type") == "playback_updated"
        assert pb_on_guest.get("playbackState") == "playing"
        assert pb_on_guest.get("currentTime") == 15.0
        print(" [PASS] Video Playback Sync broadcast verified (state=playing, time=15.0s)")

        # Test Reaction Burst
        await ws_guest.send(json.dumps({
            "type": "reaction",
            "emoji": "🔥"
        }))

        reaction_on_host = json.loads(await ws_host.recv())
        reaction_on_guest = json.loads(await ws_guest.recv())
        assert reaction_on_host.get("type") == "reaction_burst"
        assert reaction_on_host.get("emoji") == "🔥"
        print(" [PASS] Floating Reaction Burst broadcast verified (🔥)")

        # Test Sync Request
        await ws_guest.send(json.dumps({"type": "sync_request"}))
        sync_resp = json.loads(await ws_guest.recv())
        assert sync_resp.get("type") == "sync_response"
        assert sync_resp.get("playbackState") == "playing"
        print(f" [PASS] Precision Drift Sync Request verified (Server Time: {sync_resp.get('currentTime'):.2f}s)")

    print("\n🎉 ALL TESTS PASSED SUCCESSFULLY! Everything is fully functional and ready.")

if __name__ == "__main__":
    asyncio.run(test_all())
