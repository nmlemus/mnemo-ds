"""
Parse DSAgent events.jsonl files into structured Python dataclasses.
Handles all DSAgent event types: session_start, session_resumed, session_end,
round_start, round_end, user_message, llm_request, llm_response, plan_update,
code_execution, tool_execution, thinking, answer, artifact_saved, error, intent,
summarization.
"""
import json
import uuid as uuid_lib
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Optional


def _s(val, default=""):
    """Safely convert a value to string, handling None."""
    if val is None:
        return default
    return str(val)


@dataclass
class ParsedLLMCall:
    id: str
    round_number: int
    model: str = ""
    tokens_used: int = 0
    latency_ms: int = 0
    temperature: float = 0.0
    max_tokens: int = 0
    has_code: bool = False
    has_plan: bool = False
    has_answer: bool = False
    thinking: str = ""


@dataclass
class ParsedCodeExecution:
    id: str
    round_number: int
    code: str = ""
    success: bool = True
    output: str = ""
    error: str = ""
    images_count: int = 0
    execution_time_ms: int = 0
    code_lines: int = 0


@dataclass
class ParsedToolCall:
    id: str
    round_number: int
    tool_name: str = ""
    arguments_summary: str = ""
    success: bool = True
    result: str = ""
    error: str = ""
    execution_time_ms: int = 0


@dataclass
class ParsedPlan:
    id: str
    raw_text: str = ""
    total_steps: int = 0
    completed_steps: int = 0
    steps: list[dict] = field(default_factory=list)


@dataclass
class ParsedArtifact:
    id: str
    artifact_type: str = ""
    path: str = ""
    filename: str = ""
    size_bytes: int = 0


@dataclass
class ParsedError:
    id: str
    error_type: str = ""
    message: str = ""
    traceback: str = ""
    round_number: int = 0


@dataclass
class ParsedRound:
    number: int
    llm_calls: list[ParsedLLMCall] = field(default_factory=list)
    code_executions: list[ParsedCodeExecution] = field(default_factory=list)
    tool_calls: list[ParsedToolCall] = field(default_factory=list)


@dataclass
class ParsedRun:
    id: str
    run_id: str
    file_path: str
    project: str = ""
    model: str = ""
    intent: str = ""
    status: str = "unknown"
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    total_rounds: int = 0
    total_tokens: int = 0
    user_message: str = ""
    rounds: list[ParsedRound] = field(default_factory=list)
    llm_calls: list[ParsedLLMCall] = field(default_factory=list)
    code_executions: list[ParsedCodeExecution] = field(default_factory=list)
    tool_calls: list[ParsedToolCall] = field(default_factory=list)
    plans: list[ParsedPlan] = field(default_factory=list)
    artifacts: list[ParsedArtifact] = field(default_factory=list)
    errors: list[ParsedError] = field(default_factory=list)
    messages: list[dict] = field(default_factory=list)  # {role, content, timestamp}
    answer: Optional[dict] = None  # {text, accepted, rejection_reason}


def _parse_timestamp(ts: str | None) -> Optional[datetime]:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts)
    except (ValueError, AttributeError):
        return None


def parse_events_jsonl(file_path: str) -> ParsedRun:
    """Parse a DSAgent events.jsonl file into a ParsedRun."""
    path = Path(file_path)
    # Extract run_id from directory structure: workspace/runs/{run_id}/logs/events.jsonl
    run_id = path.parent.parent.name if path.parent.name == "logs" else path.stem

    run = ParsedRun(
        id=f"r_{run_id[:16]}",
        run_id=run_id,
        file_path=file_path,
    )

    current_round = 0
    rounds_map: dict[int, ParsedRound] = {}
    pending_llm_call: Optional[ParsedLLMCall] = None

    with open(file_path, "r") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                event = json.loads(line)
            except json.JSONDecodeError:
                continue

            event_type = event.get("type", "")
            data = event.get("data", {})
            timestamp = _parse_timestamp(event.get("timestamp"))
            round_num = event.get("round", current_round)

            if event_type in ("session_start", "session_resumed"):
                run.started_at = timestamp
                run.status = "running"
                if data.get("session_id"):
                    run.run_id = data["session_id"]
                    run.id = f"r_{run.run_id[:16]}"

            elif event_type in ("session_end", "session_paused"):
                run.ended_at = timestamp
                run.status = "completed" if event_type == "session_end" else "paused"

            elif event_type == "user_message":
                run.user_message = _s(data.get("message"))[:2000]
                run.messages.append({
                    "role": "user",
                    "content": run.user_message,
                    "timestamp": event.get("timestamp"),
                })

            elif event_type == "intent":
                run.intent = data.get("intent", "")

            elif event_type == "round_start":
                current_round = data.get("round", round_num)
                if current_round not in rounds_map:
                    rounds_map[current_round] = ParsedRound(number=current_round)

            elif event_type == "round_end":
                run.total_rounds = max(run.total_rounds, current_round)

            elif event_type == "llm_request":
                llm_id = f"llm_{run.run_id[:8]}_{event.get('event_id', uuid_lib.uuid4().hex[:6])}"
                pending_llm_call = ParsedLLMCall(
                    id=llm_id,
                    round_number=round_num,
                    model=data.get("model", ""),
                    temperature=data.get("temperature", 0.0),
                    max_tokens=data.get("max_tokens", 0),
                )
                if not run.model and data.get("model"):
                    run.model = data["model"]

            elif event_type == "llm_response":
                if pending_llm_call:
                    pending_llm_call.tokens_used = data.get("tokens_used", 0)
                    pending_llm_call.latency_ms = data.get("latency_ms", 0)
                    pending_llm_call.has_code = data.get("has_code", False)
                    pending_llm_call.has_plan = data.get("has_plan", False)
                    pending_llm_call.has_answer = data.get("has_answer", False)
                    run.llm_calls.append(pending_llm_call)
                    run.total_tokens += pending_llm_call.tokens_used

                    if round_num not in rounds_map:
                        rounds_map[round_num] = ParsedRound(number=round_num)
                    rounds_map[round_num].llm_calls.append(pending_llm_call)

                    # Add assistant message
                    response_text = data.get("response", "")
                    if response_text:
                        run.messages.append({
                            "role": "assistant",
                            "content": str(response_text)[:2000],
                            "timestamp": event.get("timestamp"),
                        })

                    pending_llm_call = None

            elif event_type == "thinking":
                if pending_llm_call:
                    pending_llm_call.thinking = _s(data.get("thinking"))[:1000]

            elif event_type == "plan_update":
                plan_id = f"plan_{run.run_id[:8]}_{len(run.plans)}"
                plan = ParsedPlan(
                    id=plan_id,
                    raw_text=_s(data.get("plan_text"))[:3000],
                    total_steps=data.get("total_steps", 0),
                    completed_steps=data.get("completed_steps", 0),
                )
                run.plans.append(plan)

            elif event_type == "code_execution":
                exec_id = f"ce_{run.run_id[:8]}_{event.get('event_id', uuid_lib.uuid4().hex[:6])}"
                code_exec = ParsedCodeExecution(
                    id=exec_id,
                    round_number=round_num,
                    code=_s(data.get("code"))[:5000],
                    success=data.get("success", True),
                    output=_s(data.get("output"))[:2000],
                    error=data.get("error", ""),
                    images_count=data.get("images_count", 0),
                    execution_time_ms=data.get("execution_time_ms", 0),
                    code_lines=data.get("code_lines", 0),
                )
                run.code_executions.append(code_exec)

                if round_num not in rounds_map:
                    rounds_map[round_num] = ParsedRound(number=round_num)
                rounds_map[round_num].code_executions.append(code_exec)

                if not code_exec.success and code_exec.error:
                    err_id = f"e_{exec_id}"
                    run.errors.append(ParsedError(
                        id=err_id,
                        error_type="CodeExecutionError",
                        message=code_exec.error[:500],
                        round_number=round_num,
                    ))

            elif event_type == "tool_execution":
                tc_id = f"tc_{run.run_id[:8]}_{event.get('event_id', uuid_lib.uuid4().hex[:6])}"
                tool_call = ParsedToolCall(
                    id=tc_id,
                    round_number=round_num,
                    tool_name=data.get("tool_name", ""),
                    arguments_summary=_s(data.get("arguments"))[:500],
                    success=data.get("success", True),
                    result=_s(data.get("result"))[:500],
                    error=data.get("error", ""),
                    execution_time_ms=data.get("execution_time_ms", 0),
                )
                run.tool_calls.append(tool_call)

                if round_num not in rounds_map:
                    rounds_map[round_num] = ParsedRound(number=round_num)
                rounds_map[round_num].tool_calls.append(tool_call)

            elif event_type == "artifact_saved":
                art_id = f"art_{run.run_id[:8]}_{len(run.artifacts)}"
                artifact_path = data.get("path", "")
                run.artifacts.append(ParsedArtifact(
                    id=art_id,
                    artifact_type=data.get("artifact_type", ""),
                    path=artifact_path,
                    filename=Path(artifact_path).name if artifact_path else "",
                    size_bytes=data.get("size_bytes", 0),
                ))

            elif event_type == "answer":
                run.answer = {
                    "text": _s(data.get("answer"))[:3000],
                    "accepted": data.get("accepted", True),
                    "rejection_reason": data.get("rejection_reason", ""),
                }

            elif event_type == "error":
                err_id = f"e_{run.run_id[:8]}_{event.get('event_id', uuid_lib.uuid4().hex[:6])}"
                run.errors.append(ParsedError(
                    id=err_id,
                    error_type=data.get("error_type", "Unknown"),
                    message=_s(data.get("error"))[:500],
                    traceback=_s(data.get("traceback"))[:2000],
                    round_number=round_num,
                ))

    # Build rounds list sorted by number
    run.rounds = [rounds_map[k] for k in sorted(rounds_map.keys())]
    run.total_rounds = max(run.total_rounds, len(run.rounds))

    # Infer status if not set
    if run.status == "running":
        run.status = "completed"

    return run
