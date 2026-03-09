"""In-app help chat endpoint for MnemoDS."""
from fastapi import APIRouter
from pydantic import BaseModel
from config import get_settings

router = APIRouter(prefix="/help", tags=["help"])

SYSTEM_PROMPT = """You are the MnemoDS Help Assistant. You help users understand and use the MnemoDS application.

MnemoDS is a full-stack web app that ingests DSAgent (Data Science Agent) run logs into a Neo4j knowledge graph, providing visualization, analytics, and natural language querying.

## Data Source
- DSAgent produces events.jsonl files in workspace/runs/{run_id}/logs/
- Each event has: event_id, timestamp, round, type, data
- Event types: session_start, round_start/end, llm_request/response, code_execution, plan_update, tool_execution, artifact_saved, answer, error, thinking, intent

## Application Pages

### Dashboard (/)
- KPI cards: Total Runs, Code Executions, Artifacts, Avg Health
- LLM usage by model, Code success rate, Top libraries, Recent runs

### Upload (/upload)
- Upload events.jsonl files from DSAgent runs
- Processing happens in background via Celery

### Graph Explorer (/graph)
- Interactive sigma.js graph: Run -> Rounds -> LLMCalls/CodeExecutions/ToolCalls
- Node colors: Indigo=Run, Purple=Round, Orange=LLMCall, Green=CodeExecution, Yellow=Artifact, Red=Error

### Run Timeline (/runs/:id)
- Round-by-round chronological view of a run
- Shows: LLM calls, code executions with syntax highlighting, plan updates, errors

### Agent Health (/health)
- 6-dimension radar chart: Code Success (25%), Plan Completion (20%), LLM Efficiency (15%), Error Recovery (15%), Artifact Production (15%), Answer Quality (10%)

### Ask AI (/rag)
- Natural language queries about runs
- Example: "What models were trained?" "Which runs had errors?"

### Live Events (/events)
- Real-time WebSocket stream of DSAgent events

## Quick Start
1. cp .env.example .env && edit .env
2. docker compose up
3. Open http://localhost:3001
4. Upload events.jsonl or use scripts/ingest_runs.py

Answer helpfully and concisely."""


class HelpMessage(BaseModel):
    role: str
    content: str


class HelpChatRequest(BaseModel):
    message: str
    history: list[HelpMessage] = []


class HelpChatResponse(BaseModel):
    answer: str


@router.post("/chat", response_model=HelpChatResponse)
async def help_chat(req: HelpChatRequest):
    settings = get_settings()

    if not settings.anthropic_api_key:
        return HelpChatResponse(
            answer="AI help requires an Anthropic API key. Set ANTHROPIC_API_KEY in your .env file."
        )

    try:
        from anthropic import AsyncAnthropic
        client = AsyncAnthropic(api_key=settings.anthropic_api_key)

        messages = []
        for msg in req.history[-10:]:
            messages.append({"role": msg.role, "content": msg.content})
        messages.append({"role": "user", "content": req.message})

        response = await client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=1000,
            system=SYSTEM_PROMPT,
            messages=messages,
        )
        answer = response.content[0].text
    except Exception as e:
        answer = f"Sorry, I encountered an error: {str(e)}"

    return HelpChatResponse(answer=answer)
