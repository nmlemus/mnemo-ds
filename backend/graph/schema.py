"""Neo4j schema for MnemoDS: DS-specific node labels, constraints, and indexes."""
from db.neo4j import run_write

CONSTRAINTS = [
    "CREATE CONSTRAINT run_id_unique IF NOT EXISTS FOR (r:Run) REQUIRE r.id IS UNIQUE",
    "CREATE CONSTRAINT round_id_unique IF NOT EXISTS FOR (r:Round) REQUIRE r.id IS UNIQUE",
    "CREATE CONSTRAINT message_id_unique IF NOT EXISTS FOR (m:Message) REQUIRE m.id IS UNIQUE",
    "CREATE CONSTRAINT llmcall_id_unique IF NOT EXISTS FOR (l:LLMCall) REQUIRE l.id IS UNIQUE",
    "CREATE CONSTRAINT execution_id_unique IF NOT EXISTS FOR (e:CodeExecution) REQUIRE e.id IS UNIQUE",
    "CREATE CONSTRAINT toolcall_id_unique IF NOT EXISTS FOR (t:ToolCall) REQUIRE t.id IS UNIQUE",
    "CREATE CONSTRAINT plan_id_unique IF NOT EXISTS FOR (p:Plan) REQUIRE p.id IS UNIQUE",
    "CREATE CONSTRAINT planstep_id_unique IF NOT EXISTS FOR (ps:PlanStep) REQUIRE ps.id IS UNIQUE",
    "CREATE CONSTRAINT artifact_id_unique IF NOT EXISTS FOR (a:Artifact) REQUIRE a.id IS UNIQUE",
    "CREATE CONSTRAINT error_id_unique IF NOT EXISTS FOR (e:Error) REQUIRE e.id IS UNIQUE",
    "CREATE CONSTRAINT dataset_id_unique IF NOT EXISTS FOR (d:Dataset) REQUIRE d.id IS UNIQUE",
    "CREATE CONSTRAINT model_id_unique IF NOT EXISTS FOR (m:Model) REQUIRE m.id IS UNIQUE",
    "CREATE CONSTRAINT concept_name_unique IF NOT EXISTS FOR (c:Concept) REQUIRE c.name IS UNIQUE",
    "CREATE CONSTRAINT project_id_unique IF NOT EXISTS FOR (p:Project) REQUIRE p.id IS UNIQUE",
]

INDEXES = [
    "CREATE INDEX run_project IF NOT EXISTS FOR (r:Run) ON (r.project)",
    "CREATE INDEX run_status IF NOT EXISTS FOR (r:Run) ON (r.status)",
    "CREATE INDEX run_user IF NOT EXISTS FOR (r:Run) ON (r.user_id)",
    "CREATE INDEX round_run IF NOT EXISTS FOR (r:Round) ON (r.run_id)",
    "CREATE INDEX message_run IF NOT EXISTS FOR (m:Message) ON (m.run_id)",
    "CREATE INDEX message_role IF NOT EXISTS FOR (m:Message) ON (m.role)",
    "CREATE INDEX execution_run IF NOT EXISTS FOR (e:CodeExecution) ON (e.run_id)",
    "CREATE INDEX execution_success IF NOT EXISTS FOR (e:CodeExecution) ON (e.success)",
    "CREATE INDEX artifact_type IF NOT EXISTS FOR (a:Artifact) ON (a.artifact_type)",
    "CREATE INDEX artifact_run IF NOT EXISTS FOR (a:Artifact) ON (a.run_id)",
    "CREATE INDEX llmcall_model IF NOT EXISTS FOR (l:LLMCall) ON (l.model)",
    "CREATE INDEX llmcall_run IF NOT EXISTS FOR (l:LLMCall) ON (l.run_id)",
    "CREATE INDEX error_run IF NOT EXISTS FOR (e:Error) ON (e.run_id)",
    "CREATE INDEX error_resolved IF NOT EXISTS FOR (e:Error) ON (e.resolved)",
    "CREATE INDEX project_user IF NOT EXISTS FOR (p:Project) ON (p.user_id)",
    "CREATE INDEX toolcall_run IF NOT EXISTS FOR (t:ToolCall) ON (t.run_id)",
]

VECTOR_INDEXES = [
    """CREATE VECTOR INDEX message_embedding IF NOT EXISTS
       FOR (m:Message) ON (m.embedding)
       OPTIONS {indexConfig: {`vector.dimensions`: 1536, `vector.similarity_function`: 'cosine'}}""",
    """CREATE VECTOR INDEX concept_embedding IF NOT EXISTS
       FOR (c:Concept) ON (c.embedding)
       OPTIONS {indexConfig: {`vector.dimensions`: 1536, `vector.similarity_function`: 'cosine'}}""",
]

FULLTEXT_INDEXES = [
    "CREATE FULLTEXT INDEX message_fulltext IF NOT EXISTS FOR (m:Message) ON EACH [m.content]",
    "CREATE FULLTEXT INDEX concept_fulltext IF NOT EXISTS FOR (c:Concept) ON EACH [c.name]",
    "CREATE FULLTEXT INDEX code_fulltext IF NOT EXISTS FOR (e:CodeExecution) ON EACH [e.code, e.output]",
]


async def init_schema():
    for query in CONSTRAINTS + INDEXES + VECTOR_INDEXES + FULLTEXT_INDEXES:
        try:
            await run_write(query)
        except Exception as e:
            if "already exists" not in str(e).lower() and "equivalent" not in str(e).lower():
                print(f"Schema init warning: {e}")
