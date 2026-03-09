"""Generate one-line AI summaries for DSAgent hook events."""
import json
from config import get_settings


async def summarize_event(event_type: str, tool_name: str | None, payload: dict | None) -> str:
    """Generate a brief summary of a hook event."""
    settings = get_settings()
    summary = _rule_based_summary(event_type, tool_name, payload)

    if not settings.anthropic_api_key:
        return summary

    try:
        from anthropic import AsyncAnthropic
        client = AsyncAnthropic(api_key=settings.anthropic_api_key)

        payload_str = json.dumps(payload, default=str)[:500] if payload else ""
        prompt = (
            f"Generate a one-line summary (max 100 chars) of this DSAgent event.\n"
            f"Event type: {event_type}\n"
            f"Tool: {tool_name or 'N/A'}\n"
            f"Payload excerpt: {payload_str}\n"
            f"Summary:"
        )

        response = await client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=50,
            messages=[{"role": "user", "content": prompt}],
        )
        return response.content[0].text.strip()[:150]
    except Exception:
        return summary


def _rule_based_summary(event_type: str, tool_name: str | None, payload: dict | None) -> str:
    payload = payload or {}

    if event_type == "AGENT_STARTED":
        return "Agent started task"
    elif event_type == "AGENT_FINISHED":
        return "Agent completed task"
    elif event_type == "AGENT_ERROR":
        err = str(payload.get("error", ""))[:60]
        return f"Agent error: {err}" if err else "Agent encountered error"
    elif event_type == "ROUND_STARTED":
        return f"Round {payload.get('round', '?')} started"
    elif event_type == "ROUND_FINISHED":
        return f"Round {payload.get('round', '?')} completed"
    elif event_type == "LLM_CALL_STARTED":
        model = payload.get("model", "")
        return f"LLM call: {model}" if model else "LLM call started"
    elif event_type == "LLM_CALL_FINISHED":
        tokens = payload.get("tokens_used", 0)
        return f"LLM responded ({tokens} tokens)"
    elif event_type == "CODE_EXECUTING":
        return "Executing code..."
    elif event_type == "CODE_SUCCESS":
        return "Code executed successfully"
    elif event_type == "CODE_FAILED":
        err = str(payload.get("error", ""))[:60]
        return f"Code failed: {err}" if err else "Code execution failed"
    elif event_type == "PLAN_CREATED":
        return "Plan created"
    elif event_type == "PLAN_UPDATED":
        return "Plan updated"
    elif event_type == "PLAN_STEP_COMPLETED":
        return "Plan step completed"
    elif event_type == "TOOL_CALLING":
        return f"Calling tool: {tool_name or 'unknown'}"
    elif event_type == "TOOL_SUCCESS":
        return f"Tool {tool_name or 'unknown'} succeeded"
    elif event_type == "TOOL_FAILED":
        return f"Tool {tool_name or 'unknown'} failed"
    elif event_type == "ANSWER_ACCEPTED":
        return "Answer accepted"
    elif event_type == "ANSWER_REJECTED":
        return "Answer rejected"
    elif event_type == "NOTEBOOK_SAVED":
        return "Notebook saved"

    return f"Event: {event_type}"
