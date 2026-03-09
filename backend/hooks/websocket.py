"""WebSocket manager for real-time event broadcasting."""
import json
from fastapi import WebSocket


class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, data: dict):
        message = json.dumps(data, default=str)
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception:
                disconnected.append(connection)
        for conn in disconnected:
            self.disconnect(conn)

    async def send_initial_batch(self, websocket: WebSocket, events: list[dict]):
        try:
            await websocket.send_text(json.dumps({
                "type": "initial_batch",
                "events": events,
            }, default=str))
        except Exception:
            self.disconnect(websocket)


manager = ConnectionManager()
