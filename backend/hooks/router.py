"""
Hook event API routes: receive DSAgent events in real-time,
store in SQLite, broadcast via WebSocket.
"""
import json
import uuid
import asyncio
from datetime import datetime, timezone
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from pydantic import BaseModel
from db.sqlite import get_engine, HookEvent
from sqlalchemy.orm import Session as DBSession
from hooks.websocket import manager
from hooks.summarizer import summarize_event

router = APIRouter(prefix="/hooks", tags=["hooks"])


class DSAgentEventPayload(BaseModel):
    source_app: str = "dsagent"
    session_id: str | None = None
    event_type: str
    round_num: int = 0
    tool_name: str | None = None
    data: dict | None = None
    timestamp: str | None = None
    model_name: str | None = None


@router.post("/event")
async def receive_event(event: DSAgentEventPayload):
    """Receive a DSAgent event. No auth required for local use."""
    engine = get_engine()

    full_payload = event.data or {}
    summary = await summarize_event(event.event_type, event.tool_name, full_payload)

    event_id = str(uuid.uuid4())
    ts = datetime.now(timezone.utc)
    if event.timestamp:
        try:
            ts = datetime.fromisoformat(event.timestamp.replace("Z", "+00:00"))
        except (ValueError, AttributeError):
            pass

    with DBSession(engine) as db:
        hook_event = HookEvent(
            id=event_id,
            source_app=event.source_app,
            session_id=event.session_id,
            hook_event_type=event.event_type,
            tool_name=event.tool_name,
            payload_json=json.dumps(full_payload, default=str) if full_payload else None,
            summary=summary,
            model_name=event.model_name,
            timestamp=ts,
        )
        db.add(hook_event)
        db.commit()

    broadcast_data = {
        "type": "new_event",
        "event": {
            "id": event_id,
            "source_app": event.source_app,
            "session_id": event.session_id,
            "hook_event_type": event.event_type,
            "tool_name": event.tool_name,
            "summary": summary,
            "model_name": event.model_name,
            "timestamp": ts.isoformat(),
            "payload": full_payload,
            "round_num": event.round_num,
        },
    }
    asyncio.create_task(manager.broadcast(broadcast_data))

    return {"status": "ok", "event_id": event_id, "summary": summary}


@router.get("/events")
async def list_events(
    limit: int = Query(50, ge=1, le=500),
    session_id: str | None = None,
    event_type: str | None = None,
):
    engine = get_engine()
    with DBSession(engine) as db:
        query = db.query(HookEvent).order_by(HookEvent.timestamp.desc())
        if session_id:
            query = query.filter(HookEvent.session_id == session_id)
        if event_type:
            query = query.filter(HookEvent.hook_event_type == event_type)
        events = query.limit(limit).all()

    return [
        {
            "id": e.id,
            "source_app": e.source_app,
            "session_id": e.session_id,
            "hook_event_type": e.hook_event_type,
            "tool_name": e.tool_name,
            "summary": e.summary,
            "model_name": e.model_name,
            "timestamp": e.timestamp.isoformat() if e.timestamp else None,
            "payload": json.loads(e.payload_json) if e.payload_json else None,
        }
        for e in events
    ]


@router.get("/sessions")
async def list_hook_sessions():
    engine = get_engine()
    with DBSession(engine) as db:
        from sqlalchemy import func
        results = (
            db.query(
                HookEvent.session_id,
                HookEvent.source_app,
                func.count(HookEvent.id).label("event_count"),
                func.min(HookEvent.timestamp).label("first_event"),
                func.max(HookEvent.timestamp).label("last_event"),
            )
            .filter(HookEvent.session_id.isnot(None))
            .group_by(HookEvent.session_id, HookEvent.source_app)
            .order_by(func.max(HookEvent.timestamp).desc())
            .limit(50)
            .all()
        )

    return [
        {
            "session_id": r.session_id,
            "source_app": r.source_app,
            "event_count": r.event_count,
            "first_event": r.first_event.isoformat() if r.first_event else None,
            "last_event": r.last_event.isoformat() if r.last_event else None,
        }
        for r in results
    ]


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)

    engine = get_engine()
    with DBSession(engine) as db:
        recent = (
            db.query(HookEvent)
            .order_by(HookEvent.timestamp.desc())
            .limit(50)
            .all()
        )
    initial_events = [
        {
            "id": e.id,
            "source_app": e.source_app,
            "session_id": e.session_id,
            "hook_event_type": e.hook_event_type,
            "tool_name": e.tool_name,
            "summary": e.summary,
            "model_name": e.model_name,
            "timestamp": e.timestamp.isoformat() if e.timestamp else None,
            "payload": json.loads(e.payload_json) if e.payload_json else None,
        }
        for e in reversed(recent)
    ]
    await manager.send_initial_batch(websocket, initial_events)

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
