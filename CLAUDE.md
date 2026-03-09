# MnemoDS

**Turn Data Science agent runs into knowledge.**

MnemoDS applies the MnemoGraph architecture to DSAgent, providing traceability, visualization, and analytics for Data Science workflows. It ingests DSAgent's `events.jsonl` run logs and session data into a Neo4j knowledge graph.

---

## Source Project

Architecture, patterns, and code are adapted from **MnemoGraph**:
`/Users/nmlemus/projects/genai/MnemoGraph/`

## DSAgent Source

The agent whose runs we ingest:
`/Users/nmlemus/projects/dsagent/dsagent/`

---

## Tech Stack

- **Backend**: Python 3.12, FastAPI, Celery + Redis, Neo4j 5.23+, SQLite (SQLAlchemy 2.0)
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Zustand, React Query, Sigma.js, Recharts
- **AI**: Anthropic Claude API (extraction, RAG, help), OpenAI Embeddings (vector search)
- **Infra**: Docker Compose (Neo4j, Redis, Backend, Worker, Frontend/Nginx)
- **Ports**: Frontend 3001, Backend 8001 (different from MnemoGraph's 3000/8000)

---

## Project Structure

```
mnemo-ds/
├── docker-compose.yml
├── .env.example
├── backend/
│   ├── main.py              # FastAPI app (title: MnemoDS)
│   ├── config.py            # Pydantic Settings (env vars)
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── auth/                # JWT auth (copied from MnemoGraph)
│   ├── db/                  # Neo4j + SQLite drivers (copied)
│   ├── ingestion/
│   │   ├── parser.py        # NEW: Parse DSAgent events.jsonl
│   │   ├── graph_writer.py  # NEW: DS-specific graph writer
│   │   ├── extractor.py     # ADAPTED: DS concept extraction
│   │   ├── embedder.py      # Copied from MnemoGraph
│   │   ├── tasks.py         # ADAPTED: DS ingestion Celery task
│   │   └── router.py        # ADAPTED: Upload events.jsonl or run dir
│   ├── graph/
│   │   ├── schema.py        # ADAPTED: DS node labels + indexes
│   │   ├── queries.py       # NEW: DS-specific Cypher queries
│   │   └── router.py        # ADAPTED: DS graph endpoints
│   ├── analytics/
│   │   ├── router.py        # ADAPTED: DS analytics endpoints
│   │   └── metrics.py       # NEW: DS agent health (6 dimensions)
│   ├── rag/                 # GraphRAG (copied from MnemoGraph)
│   ├── hooks/               # ADAPTED: Receive DSAgent callbacks
│   └── help/                # ADAPTED: DS documentation context
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── api/             # Typed axios clients
│   │   ├── store/           # Zustand state
│   │   ├── hooks/           # useWebSocket, etc.
│   │   ├── pages/
│   │   │   ├── DashboardPage.tsx       # DS KPIs
│   │   │   ├── UploadPage.tsx          # Upload events.jsonl
│   │   │   ├── GraphPage.tsx           # DS node colors
│   │   │   ├── RunTimelinePage.tsx     # NEW: Round-by-round narrative
│   │   │   ├── TimelinePage.tsx        # Run list
│   │   │   ├── AgentHealthPage.tsx     # DS health dimensions
│   │   │   ├── ModelRegistryPage.tsx   # NEW: Model tracking
│   │   │   ├── ArtifactGalleryPage.tsx # NEW: Artifact browser
│   │   │   ├── RagPage.tsx             # GraphRAG chat
│   │   │   ├── EventFeedPage.tsx       # Live events
│   │   │   ├── HelpPage.tsx            # DS docs
│   │   │   └── LoginPage.tsx           # Auth
│   │   └── components/
│   │       ├── GraphCanvas.tsx         # Sigma.js graph
│   │       ├── RunSidebar.tsx          # NEW
│   │       ├── CodeBlock.tsx           # NEW: Syntax-highlighted code
│   │       ├── ArtifactPreview.tsx     # NEW
│   │       └── MetricCard.tsx          # Copied
│   └── Dockerfile
├── scripts/
│   ├── ingest_runs.py        # Bulk ingest from workspace/runs/
│   └── dsagent_callback.py   # Event callback for DSAgent integration
└── docs/
    └── plan.md               # Detailed implementation plan
```

---

## Neo4j Graph Schema

### Nodes
- **Project**: Groups runs by project directory
- **Run**: A single DSAgent execution (replaces MnemoGraph's Session)
- **Round**: One iteration of the agent loop
- **Message**: User or assistant message
- **LLMCall**: A single LLM API call with model, tokens, latency
- **CodeExecution**: Python code execution in Jupyter kernel
- **ToolCall**: MCP tool invocation
- **Plan / PlanStep**: Agent's plan and individual steps
- **Artifact**: Output file (chart, model, dataset, notebook)
- **Error**: Errors with type and traceback
- **Dataset**: Input dataset (CSV, etc.)
- **Model**: Trained ML model with algorithm and metrics
- **Concept**: Extracted keyword (library, algorithm, metric, data operation)

### Key Relationships
```
(Project)-[:HAS_RUN]->(Run)-[:HAS_ROUND]->(Round)
(Round)-[:HAS_LLM_CALL]->(LLMCall)-[:GENERATES_CODE]->(CodeExecution)
(CodeExecution)-[:PRODUCES]->(Artifact)
(CodeExecution)-[:RAISES]->(Error)
(Model)-[:TRAINED_ON]->(Dataset)
(Round)-[:NEXT]->(Round)
```

See `docs/plan.md` for full schema with all relationships and indexes.

---

## DSAgent Event Types (from events.jsonl)

Primary data source: `workspace/runs/{run_id}/logs/events.jsonl`

| Event Type | Description |
|-----------|-------------|
| `session_start` / `session_resumed` / `session_end` | Run lifecycle |
| `round_start` / `round_end` | Round boundaries |
| `user_message` | User input |
| `llm_request` / `llm_response` | LLM API calls |
| `plan_update` | Plan creation/modification |
| `code_execution` | Python code execution results |
| `tool_execution` | MCP tool invocation results |
| `thinking` | Agent reasoning |
| `answer` | Final answer (accepted/rejected) |
| `artifact_saved` | Output files |
| `error` | Errors with type and traceback |
| `intent` | Detected intent (simple/complex) |
| `summarization` | Conversation summarization |

DSAgent also defines EventType enum with HITL events (HITL_AWAITING_*, HITL_FEEDBACK_RECEIVED, etc.) in its schema/models.py.

---

## Agent Health Dimensions (DS-specific)

| Dimension | Weight | Measures |
|-----------|--------|----------|
| Code Success | 25% | % of code executions that succeed |
| Plan Completion | 20% | % of plan steps completed |
| LLM Efficiency | 15% | Tokens per successful execution |
| Error Recovery | 15% | % of errors followed by success |
| Artifact Production | 15% | Runs producing artifacts |
| Answer Quality | 10% | % of answers accepted |

---

## Implementation Phases

### Phase 1: Foundation (copy from MnemoGraph)
1. Copy docker-compose, backend, frontend structure
2. Adapt branding (MnemoDS)
3. Adapt Neo4j schema for DS nodes
4. Implement events.jsonl parser
5. Implement DS graph writer
6. Get Dashboard + Upload working

### Phase 2: DS-Specific Features
1. Run Timeline page (round-by-round narrative)
2. DS Agent Health metrics
3. Concept extraction (libraries, algorithms, metrics)
4. Artifact tracking and display

### Phase 3: Advanced Features
1. Model Registry page
2. Artifact Gallery page
3. Real-time callback integration with DSAgent
4. Live Events feed (WebSocket)

### Phase 4: Intelligence
1. GraphRAG with DS-specific prompts
2. Dataset lineage visualization
3. LLM cost analysis dashboard

---

## Development Guidelines

- **Copy first, adapt second**: Start by copying MnemoGraph files, then modify for DS domain
- **MERGE-based idempotency**: All Neo4j writes use MERGE to prevent duplicates
- **Async throughout**: All backend handlers are `async def`, use `await` for DB ops
- **Fallback strategies**: LLM extraction falls back to keyword regex; vector search falls back to fulltext
- **Type safety**: Pydantic models on backend, TypeScript on frontend
- **Modular routers**: One FastAPI router per domain (auth, ingestion, graph, analytics, rag, hooks, help)

## Key Differences from MnemoGraph

| Aspect | MnemoGraph | MnemoDS |
|--------|-----------|---------|
| Data source | Claude Code .jsonl conversations | DSAgent events.jsonl runs |
| Primary entity | Session (conversation) | Run (agent execution) |
| Sub-entity | Turn (user/assistant pair) | Round (plan-execute loop) |
| Code tracking | CodeExecution from tool results | CodeExecution with Jupyter kernel details |
| Unique features | Error recovery arcs | Model registry, artifact gallery, plan tracking |
| Ports | 3000 (frontend), 8000 (backend) | 3001 (frontend), 8001 (backend) |
| Concept extraction | Generic tech concepts | DS-specific: libraries, algorithms, metrics, data ops |

---

## Quick Start

```bash
cd /Users/nmlemus/projects/dsagent/mnemo-ds
cp .env.example .env
# Edit .env: set ANTHROPIC_API_KEY, JWT_SECRET
docker compose up
open http://localhost:3001

# Ingest existing runs
python scripts/ingest_runs.py --workspace /path/to/dsagent/workspace
```
