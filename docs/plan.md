# MnemoDS — Implementation Plan

**Turn Data Science agent runs into knowledge**

MnemoDS applies the MnemoGraph architecture to DSAgent, providing traceability, visualization, and analytics for Data Science workflows. It ingests DSAgent's `events.jsonl` run logs and session data into a Neo4j knowledge graph.

---

## Source Project: MnemoGraph

Copy architecture, patterns, and as much code as possible from:
`/Users/nmlemus/projects/genai/MnemoGraph/` (formerly ConvoGraph)

### What we reuse as-is (or with minimal changes)

| MnemoGraph Component | MnemoDS Equivalent | Changes needed |
|---------------------|-------------------|----------------|
| `backend/main.py` | Same | Change title/description |
| `backend/config.py` | Same | Same env vars |
| `backend/db/neo4j.py` | Same | No changes |
| `backend/db/sqlite.py` | Same | Adapt models for DS jobs |
| `backend/auth/` | Same | No changes |
| `backend/graph/schema.py` | Adapt | DS-specific node labels + indexes |
| `backend/graph/router.py` | Adapt | DS-specific queries |
| `backend/analytics/router.py` | Adapt | DS-specific metrics |
| `backend/analytics/metrics.py` | Rewrite | DS health dimensions |
| `backend/rag/` | Same | No changes (query graph with NL) |
| `backend/help/` | Adapt | DS-specific documentation |
| `frontend/src/App.tsx` | Same structure | DS page names |
| `frontend/src/pages/LoginPage.tsx` | Same | Brand to MnemoDS |
| `frontend/src/pages/DashboardPage.tsx` | Adapt | DS KPIs |
| `frontend/src/pages/GraphPage.tsx` | Same | Different node colors |
| `frontend/src/pages/AgentHealthPage.tsx` | Adapt | DS health dimensions |
| `frontend/src/pages/RagPage.tsx` | Same | No changes |
| `frontend/src/pages/HelpPage.tsx` | Adapt | DS documentation |
| `frontend/src/components/` | Same | Minor adaptations |
| `docker-compose.yml` | Same | Change service names |
| `Dockerfile` (backend/frontend) | Same | No changes |

### What we build new

| Component | Description |
|-----------|-------------|
| `backend/ingestion/parser.py` | Parse DSAgent `events.jsonl` format |
| `backend/ingestion/graph_writer.py` | Write DS-specific nodes/relationships |
| `backend/hooks/graph_writer.py` | Real-time ingestion from DSAgent callbacks |
| `frontend/src/pages/RunTimelinePage.tsx` | Round-by-round run narrative (replaces SessionTimeline) |
| `frontend/src/pages/ModelRegistryPage.tsx` | Track trained models across runs |
| `frontend/src/pages/ArtifactGalleryPage.tsx` | Browse charts, notebooks, datasets |

---

## DSAgent Data Sources

### 1. `events.jsonl` — Primary data source

Location: `workspace/runs/{run_id}/logs/events.jsonl`

Each line is a JSON event with this structure:
```json
{
  "event_id": 1,
  "timestamp": "2026-01-29T22:43:37.247843",
  "round": 0,
  "type": "event_type",
  "data": { ... }
}
```

#### Event types and their data fields:

| Event Type | Key Fields | Graph Effect |
|-----------|------------|--------------|
| `session_start` / `session_resumed` | session_id, workspace, start_time | MERGE Run node |
| `session_end` / `session_paused` | run_id, total_events, end_time | Set Run status |
| `user_message` | message, length | Create Message role=user |
| `llm_request` | model, messages_count, temperature, max_tokens | Create LLMCall node |
| `llm_response` | response, tokens_used, latency_ms, model, has_code, has_plan, has_answer | Update LLMCall with response |
| `plan_update` | plan_text, completed_steps, total_steps | MERGE Plan + PlanStep nodes |
| `code_execution` | code, success, output, error, images_count, execution_time_ms, code_lines | Create CodeExecution node |
| `tool_execution` | tool_name, arguments, success, result, error, execution_time_ms | Create ToolCall node |
| `thinking` | thinking, length | Store as metadata on LLMCall |
| `answer` | answer, accepted, rejection_reason, answer_length | Create/update Answer node |
| `artifact_saved` | artifact_type, path, size_bytes | Create Artifact node |
| `error` | error, error_type, traceback | Create Error node |
| `round_start` / `round_end` | round | Create Round node |
| `intent` | intent (simple/complex) | Metadata on Run |
| `summarization` | messages_summarized, messages_kept | Metadata event |

### 2. Run directory structure

```
workspace/runs/{run_id}/
├── data/          # Input datasets (CSV, etc.)
├── artifacts/     # Charts (PNG), models (PKL), processed data
├── notebooks/     # Auto-generated Jupyter notebooks (.ipynb)
└── logs/
    ├── run.log        # Human-readable log
    └── events.jsonl   # Structured events (primary data source)
```

### 3. `sessions.db` — SQLite session store

Contains session metadata, conversation history, kernel snapshots. Can be used for cross-session analytics.

### 4. Real-time callback (future)

DSAgent's `AgentEngine` already has an `event_callback` parameter. We can add a callback that POSTs events to MnemoDS backend in real-time (same pattern as MnemoGraph hooks).

---

## Neo4j Graph Schema

### Node Labels

| Label | Key Properties | Description |
|-------|---------------|-------------|
| `Project` | id, name, user_id, run_count | Groups runs by project directory |
| `Run` | id, run_id, project, user_id, status, model, intent, started_at, ended_at, total_rounds, total_tokens | A single DSAgent execution run |
| `Round` | id, run_id, round_number, started_at, ended_at | One iteration of the agent loop |
| `Message` | id, run_id, role, content, turn_number, timestamp | User or assistant message |
| `LLMCall` | id, run_id, round_number, model, tokens_used, latency_ms, temperature, has_code, has_plan, has_answer | A single LLM API call |
| `CodeExecution` | id, run_id, round_number, code, success, output, error, images_count, execution_time_ms, code_lines | Python code execution in Jupyter kernel |
| `ToolCall` | id, run_id, tool_name, arguments_summary, success, error, execution_time_ms | MCP tool invocation |
| `Plan` | id, run_id, raw_text, total_steps, completed_steps | The agent's plan |
| `PlanStep` | id, plan_id, number, description, completed | Individual plan step |
| `Artifact` | id, run_id, artifact_type, path, filename, size_bytes | Output file (chart, model, dataset, notebook) |
| `Error` | id, run_id, error_type, message, traceback, resolved | An error encountered |
| `Dataset` | id, name, path, rows, columns, dtypes | Input dataset used |
| `Model` | id, name, algorithm, accuracy, metrics, run_id | Trained ML model |
| `Concept` | name, type, frequency | Extracted keyword (library, algorithm, metric, etc.) |

### Relationships

```
(Project)-[:HAS_RUN]->(Run)
(Run)-[:HAS_ROUND]->(Round)
(Run)-[:HAS_MESSAGE]->(Message)
(Run)-[:HAS_PLAN]->(Plan)
(Run)-[:USES_DATASET]->(Dataset)
(Run)-[:TRAINS_MODEL]->(Model)
(Run)-[:ENCOUNTERS_ERROR]->(Error)
(Run)-[:REFERENCES_CONCEPT]->(Concept)

(Round)-[:HAS_LLM_CALL]->(LLMCall)
(Round)-[:HAS_EXECUTION]->(CodeExecution)
(Round)-[:HAS_TOOL_CALL]->(ToolCall)
(Round)-[:NEXT]->(Round)

(Message)-[:NEXT]->(Message)

(Plan)-[:HAS_STEP]->(PlanStep)

(CodeExecution)-[:PRODUCES]->(Artifact)
(CodeExecution)-[:RAISES]->(Error)
(CodeExecution)-[:USES_LIBRARY]->(Concept)

(LLMCall)-[:GENERATES_CODE]->(CodeExecution)
(LLMCall)-[:GENERATES_PLAN]->(Plan)

(Artifact)-[:DERIVED_FROM]->(Dataset)
(Model)-[:TRAINED_ON]->(Dataset)
(Model)-[:PRODUCED_BY]->(CodeExecution)

(Concept)-[:RELATED_TO]->(Concept)
```

### Indexes

```cypher
-- Unique constraints
CREATE CONSTRAINT run_id IF NOT EXISTS FOR (r:Run) REQUIRE r.id IS UNIQUE;
CREATE CONSTRAINT round_id IF NOT EXISTS FOR (r:Round) REQUIRE r.id IS UNIQUE;
CREATE CONSTRAINT message_id IF NOT EXISTS FOR (m:Message) REQUIRE m.id IS UNIQUE;
CREATE CONSTRAINT llmcall_id IF NOT EXISTS FOR (l:LLMCall) REQUIRE l.id IS UNIQUE;
CREATE CONSTRAINT execution_id IF NOT EXISTS FOR (e:CodeExecution) REQUIRE e.id IS UNIQUE;
CREATE CONSTRAINT toolcall_id IF NOT EXISTS FOR (t:ToolCall) REQUIRE t.id IS UNIQUE;
CREATE CONSTRAINT plan_id IF NOT EXISTS FOR (p:Plan) REQUIRE p.id IS UNIQUE;
CREATE CONSTRAINT planstep_id IF NOT EXISTS FOR (ps:PlanStep) REQUIRE ps.id IS UNIQUE;
CREATE CONSTRAINT artifact_id IF NOT EXISTS FOR (a:Artifact) REQUIRE a.id IS UNIQUE;
CREATE CONSTRAINT error_id IF NOT EXISTS FOR (e:Error) REQUIRE e.id IS UNIQUE;
CREATE CONSTRAINT dataset_id IF NOT EXISTS FOR (d:Dataset) REQUIRE d.id IS UNIQUE;
CREATE CONSTRAINT model_id IF NOT EXISTS FOR (m:Model) REQUIRE m.id IS UNIQUE;
CREATE CONSTRAINT concept_name IF NOT EXISTS FOR (c:Concept) REQUIRE c.name IS UNIQUE;
CREATE CONSTRAINT project_id IF NOT EXISTS FOR (p:Project) REQUIRE p.id IS UNIQUE;

-- Performance indexes
CREATE INDEX run_project IF NOT EXISTS FOR (r:Run) ON (r.project);
CREATE INDEX run_status IF NOT EXISTS FOR (r:Run) ON (r.status);
CREATE INDEX round_run IF NOT EXISTS FOR (r:Round) ON (r.run_id);
CREATE INDEX message_run IF NOT EXISTS FOR (m:Message) ON (m.run_id);
CREATE INDEX execution_run IF NOT EXISTS FOR (e:CodeExecution) ON (e.run_id);
CREATE INDEX execution_success IF NOT EXISTS FOR (e:CodeExecution) ON (e.success);
CREATE INDEX artifact_type IF NOT EXISTS FOR (a:Artifact) ON (a.artifact_type);
CREATE INDEX artifact_run IF NOT EXISTS FOR (a:Artifact) ON (a.run_id);
CREATE INDEX llmcall_model IF NOT EXISTS FOR (l:LLMCall) ON (l.model);

-- Vector index for RAG
CREATE VECTOR INDEX message_embedding IF NOT EXISTS FOR (m:Message) ON (m.embedding)
OPTIONS {indexConfig: {`vector.dimensions`: 1536, `vector.similarity_function`: 'cosine'}};

-- Fulltext indexes
CREATE FULLTEXT INDEX message_fulltext IF NOT EXISTS FOR (m:Message) ON EACH [m.content];
CREATE FULLTEXT INDEX concept_fulltext IF NOT EXISTS FOR (c:Concept) ON EACH [c.name];
CREATE FULLTEXT INDEX code_fulltext IF NOT EXISTS FOR (e:CodeExecution) ON EACH [e.code, e.output];
```

---

## DS-Specific Agent Health Dimensions

| Dimension | Weight | What it measures | How to compute |
|-----------|--------|-----------------|----------------|
| **Code Success** | 25% | % of code executions that succeed | `success_executions / total_executions` |
| **Plan Completion** | 20% | % of plan steps completed | `completed_steps / total_steps` |
| **LLM Efficiency** | 15% | Tokens per successful execution | `1 - (avg_tokens / max_tokens)` normalized |
| **Error Recovery** | 15% | % of errors followed by successful execution | `recovered_errors / total_errors` |
| **Artifact Production** | 15% | Runs that produce meaningful artifacts | `runs_with_artifacts / total_runs` |
| **Answer Quality** | 10% | % of answers accepted (not rejected) | `accepted_answers / total_answers` |

---

## Concept Extraction (DS-specific)

Regex patterns to extract from code and LLM responses:

```python
# Libraries
_LIB_RE = r'\b(pandas|numpy|sklearn|matplotlib|seaborn|scipy|statsmodels|xgboost|lightgbm|tensorflow|keras|torch|plotly|altair)\b'

# Algorithms
_ALGO_RE = r'\b(RandomForest|GradientBoosting|XGBoost|LinearRegression|LogisticRegression|SVM|KMeans|DBSCAN|PCA|DecisionTree|NaiveBayes|NeuralNetwork|LSTM|CNN)\b'

# Metrics
_METRIC_RE = r'\b(accuracy|precision|recall|f1.score|rmse|mae|mse|r2|auc|roc|confusion.matrix|cross.validation)\b'

# Data operations
_DATA_RE = r'\b(merge|join|groupby|pivot|melt|fillna|dropna|normalize|standardize|encode|split|resample|interpolate)\b'

# File types
_FILE_RE = r'\b[\w/.-]+\.(csv|xlsx|parquet|json|pkl|h5|png|jpg|pdf|ipynb)\b'
```

---

## Ingestion Pipeline

### Batch: Upload `events.jsonl`

```
User uploads events.jsonl (or points to workspace/runs/ directory)
    │
    ▼
POST /ingest/upload (FastAPI)
    │
    ├── Save file, create IngestionJob
    └── Dispatch Celery task
            │
            ▼
        Celery Worker
            │
            ├── Parse events.jsonl line by line
            ├── Group events by round
            ├── Extract concepts from code + responses
            ├── Detect artifacts from artifact_saved events
            ├── Detect models from code (fit/train patterns)
            ├── Detect datasets from code (read_csv/load patterns)
            ├── Generate embeddings for messages
            └── Write all to Neo4j
```

### Real-time: DSAgent callback (Phase 2)

Add an `event_callback` to DSAgent's `AgentEngine` that POSTs each `AgentEvent` to MnemoDS:

```python
# In dsagent, when creating the engine:
def mnemods_callback(event: AgentEvent):
    requests.post(f"{MNEMODS_URL}/hooks/event", json=event.model_dump(mode="json"))

engine = AgentEngine(config, executor, logger, event_callback=mnemods_callback)
```

---

## Frontend Pages

### Dashboard
- **KPI cards**: Total Runs, Total Code Executions, Models Trained, Avg Health
- **LLM Usage chart**: Tokens by model, cost estimation
- **Code Success Rate**: Over time
- **Top Libraries**: Bar chart of most-used libraries
- **Recent Runs**: List with status, model, duration, artifacts count

### Run Timeline (replaces Session Timeline)
- Round-by-round chronological view
- Each round shows: LLM call → Plan update → Code execution → Output/Error
- Inline code blocks with syntax highlighting
- Inline chart previews (load artifact PNGs)
- Plan progress bar
- Sidebar: rounds, executions, artifacts, errors, libraries used

### Graph Explorer
- Same sigma.js visualization, DS-specific node colors:
  - Indigo = Run, Blue = Message, Green = CodeExecution
  - Yellow = Artifact, Red = Error, Purple = Concept
  - Cyan = Dataset, Pink = Model, Orange = LLMCall

### Model Registry (new)
- List of all trained models with: algorithm, metrics, dataset, run
- Compare models across runs
- Lineage: Dataset → Code → Model → Metrics

### Artifact Gallery (new)
- Grid view of all artifacts (charts, notebooks, datasets)
- Filter by type, run, project
- Click to preview (images inline, notebooks rendered)

### Agent Health
- 6-dimension radar chart adapted for DS metrics
- Per-project and per-model filtering

### Ask AI (RAG)
- Same GraphRAG implementation
- DS-specific suggested queries:
  - "What models were trained on the iris dataset?"
  - "Which runs had code execution errors?"
  - "What libraries are most commonly used?"

---

## Implementation Phases

### Phase 1: Foundation (copy from MnemoGraph)
1. Copy `docker-compose.yml`, `backend/`, `frontend/` structure
2. Adapt branding (MnemoDS)
3. Adapt Neo4j schema for DS nodes
4. Implement `events.jsonl` parser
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
5. Cross-run comparison analytics

### Phase 4: Intelligence
1. GraphRAG with DS-specific prompts
2. Automatic model performance tracking
3. Dataset lineage visualization
4. LLM cost analysis dashboard

---

## File Structure

```
mnemo-ds/
├── docker-compose.yml
├── .env.example
├── backend/
│   ├── main.py
│   ├── config.py
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── auth/                  # Copied from MnemoGraph
│   ├── db/                    # Copied from MnemoGraph
│   ├── ingestion/
│   │   ├── parser.py          # NEW: Parse DSAgent events.jsonl
│   │   ├── graph_writer.py    # NEW: DS-specific graph writer
│   │   ├── extractor.py       # ADAPTED: DS concept extraction
│   │   ├── embedder.py        # Copied from MnemoGraph
│   │   ├── tasks.py           # ADAPTED: DS ingestion task
│   │   └── router.py          # ADAPTED: Upload events.jsonl or run dir
│   ├── graph/
│   │   ├── schema.py          # ADAPTED: DS node labels + indexes
│   │   ├── queries.py         # NEW: DS-specific Cypher queries
│   │   └── router.py          # ADAPTED: DS graph endpoints
│   ├── analytics/
│   │   ├── router.py          # ADAPTED: DS analytics endpoints
│   │   └── metrics.py         # NEW: DS agent health computation
│   ├── rag/                   # Copied from MnemoGraph
│   ├── hooks/                 # ADAPTED: Receive DSAgent callbacks
│   └── help/                  # ADAPTED: DS documentation
├── frontend/
│   ├── src/
│   │   ├── api/               # ADAPTED: DS API types
│   │   ├── store/             # Copied from MnemoGraph
│   │   ├── hooks/             # Copied from MnemoGraph
│   │   ├── pages/
│   │   │   ├── DashboardPage.tsx      # ADAPTED: DS KPIs
│   │   │   ├── UploadPage.tsx         # ADAPTED: Upload events.jsonl
│   │   │   ├── GraphPage.tsx          # ADAPTED: DS node colors
│   │   │   ├── RunTimelinePage.tsx    # NEW: Round-by-round narrative
│   │   │   ├── TimelinePage.tsx       # ADAPTED: Run list
│   │   │   ├── AgentHealthPage.tsx    # ADAPTED: DS dimensions
│   │   │   ├── ModelRegistryPage.tsx  # NEW: Model tracking
│   │   │   ├── ArtifactGalleryPage.tsx # NEW: Artifact browser
│   │   │   ├── RagPage.tsx            # Copied from MnemoGraph
│   │   │   ├── EventFeedPage.tsx      # ADAPTED: DS event types
│   │   │   ├── HelpPage.tsx           # ADAPTED: DS docs
│   │   │   └── LoginPage.tsx          # Copied from MnemoGraph
│   │   └── components/
│   │       ├── GraphCanvas.tsx        # Copied from MnemoGraph
│   │       ├── RunSidebar.tsx         # NEW: Run stats sidebar
│   │       ├── CodeBlock.tsx          # NEW: Syntax-highlighted code
│   │       ├── ArtifactPreview.tsx    # NEW: Inline image/notebook preview
│   │       └── MetricCard.tsx         # Copied from MnemoGraph
│   └── Dockerfile
├── scripts/
│   ├── ingest_runs.py         # Bulk ingest from workspace/runs/
│   └── dsagent_callback.py    # Event callback for DSAgent integration
└── docs/
    └── plan.md                # This file
```

---

## Quick Start (target)

```bash
# 1. Clone and configure
cd /Users/nmlemus/projects/dsagent/mnemo-ds
cp .env.example .env
# Edit .env — set ANTHROPIC_API_KEY and JWT_SECRET

# 2. Start services
docker compose up

# 3. Open the app
open http://localhost:3001  # Different port from MnemoGraph

# 4. Ingest existing runs
python scripts/ingest_runs.py --workspace /path/to/dsagent/workspace

# 5. Or add real-time callback to dsagent
# Set MNEMODS_URL=http://localhost:3001 in dsagent's .env
```
