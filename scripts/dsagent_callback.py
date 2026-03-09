#!/usr/bin/env python3
"""
DSAgent event callback that POSTs events to MnemoDS backend in real-time.

Usage in DSAgent:
    from scripts.dsagent_callback import create_mnemods_callback
    callback = create_mnemods_callback("http://localhost:8001")
    engine = AgentEngine(config, executor, logger, event_callback=callback)
"""
import os
import json
import requests
from datetime import datetime


def create_mnemods_callback(
    mnemods_url: str | None = None,
    session_id: str | None = None,
):
    """Create an event callback that sends events to MnemoDS."""
    url = mnemods_url or os.environ.get("MNEMODS_URL", "http://localhost:8001")
    endpoint = f"{url}/hooks/event"

    def callback(event):
        """Send a DSAgent AgentEvent to MnemoDS."""
        try:
            # Handle both dict and Pydantic model
            if hasattr(event, "model_dump"):
                event_data = event.model_dump(mode="json")
            elif isinstance(event, dict):
                event_data = event
            else:
                return

            payload = {
                "source_app": "dsagent",
                "session_id": session_id or event_data.get("data", {}).get("session_id"),
                "event_type": event_data.get("type", "unknown"),
                "round_num": event_data.get("round_num", 0),
                "data": event_data.get("data", {}),
                "timestamp": event_data.get("timestamp", datetime.now().isoformat()),
            }

            requests.post(endpoint, json=payload, timeout=2)
        except Exception:
            pass  # Don't let callback failures affect the agent

    return callback
