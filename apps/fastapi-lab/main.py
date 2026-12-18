import json
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse
import os

app = FastAPI(title='FastAPI Lab', version='1.0.0')

# Ensure static directory exists
os.makedirs("static", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")
app.mount("/fastapi/static", StaticFiles(directory="static"), name="fastapi_static")

DATA_FILE = "board_data.json"

class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []
        self.history: list[dict] = []
        self.bg_mode: str = "dark"
        self.load_data()

    def load_data(self):
        if os.path.exists(DATA_FILE):
            try:
                with open(DATA_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    self.history = data.get("history", [])
                    self.bg_mode = data.get("bg_mode", "dark")
            except Exception as e:
                print(f"Error loading board data: {e}")

    def save_data(self):
        try:
            with open(DATA_FILE, "w", encoding="utf-8") as f:
                json.dump({"history": self.history, "bg_mode": self.bg_mode}, f, ensure_ascii=False)
        except Exception as e:
            print(f"Error saving board data: {e}")

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        # Send current history and bg_mode to the new client
        await websocket.send_json({"type": "history", "data": self.history, "bgMode": self.bg_mode})
        # Broadcast user count
        await self.broadcast_users()

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def broadcast_users(self):
        msg = {"type": "users", "count": len(self.active_connections)}
        for connection in self.active_connections:
            await connection.send_json(msg)

    async def broadcast(self, message: dict):
        msg_type = message.get("type")
        
        # Save to history or state
        if msg_type == "clear":
            self.history.clear()
            self.save_data()
        elif msg_type == "bg_change":
            self.bg_mode = message.get("mode", "dark")
            self.save_data()
        elif msg_type in ["path", "text"]:
            self.history.append(message)
            # Limit history to prevent memory bloat
            if len(self.history) > 10000:
                self.history = self.history[-10000:]
            self.save_data()
        elif msg_type == "undo":
            client_id = message.get("clientId")
            if client_id:
                # Find the last item from this client and remove it
                for i in range(len(self.history) - 1, -1, -1):
                    if self.history[i].get("clientId") == client_id:
                        self.history.pop(i)
                        break
            self.save_data()

        for connection in self.active_connections:
            await connection.send_json(message)

manager = ConnectionManager()

@app.get('/')
@app.get('/index.html')
@app.get('/fastapi')
@app.get('/fastapi/')
@app.get('/fastapi/index.html')
def read_root():
    # Provide the html directly for the root route
    with open("static/index.html", "r", encoding="utf-8") as f:
        html = f.read()
    return HTMLResponse(content=html)

@app.get('/data')
@app.get('/fastapi/data')
def get_board_data():
    return {"bg_mode": manager.bg_mode, "total_strokes": len(manager.history), "history": manager.history}

@app.get('/board_data.json')
@app.get('/fastapi/board_data.json')
def get_board_data_json():
    return {"bg_mode": manager.bg_mode, "total_strokes": len(manager.history), "history": manager.history}

@app.get('/ranking')
@app.get('/fastapi/ranking')
def get_ranking():
    return {
        'category': 'game',
        'rankings': [
            {'rank': 1, 'name': '페이커'},
            {'rank': 2, 'name': '쵸비'},
            {'rank': 3, 'name': '쇼메이커'}
        ]
    }

@app.websocket("/ws")
@app.websocket("/fastapi/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            await manager.broadcast(message)
    except WebSocketDisconnect:
        manager.disconnect(websocket)
        await manager.broadcast_users()
