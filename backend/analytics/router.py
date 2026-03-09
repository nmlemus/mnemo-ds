"""Analytics API routes: overview, timeline, agent health, projects, trends."""
from fastapi import APIRouter, Query, Request
from auth.utils import decode_token
from db.neo4j import run_query
from analytics.metrics import compute_agent_health

router = APIRouter(prefix="/analytics", tags=["analytics"])


def _get_optional_user_id(request: Request) -> str | None:
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        try:
            payload = decode_token(auth[7:])
            return payload.get("sub")
        except Exception:
            pass
    return None


@router.get("/overview")
async def get_overview(request: Request):
    """Get high-level DS stats for the dashboard."""
    user_id = _get_optional_user_id(request)
    if user_id:
        where = "WHERE r.user_id = $user_id"
        params = {"user_id": user_id}
    else:
        where = ""
        params = {}

    result = await run_query(
        f"""
        MATCH (r:Run) {where}
        OPTIONAL MATCH (r)-[:ENCOUNTERS_ERROR]->(e:Error)
        OPTIONAL MATCH (r)-[:HAS_ROUND]->(:Round)-[:HAS_EXECUTION]->(ce:CodeExecution)
        OPTIONAL MATCH (r)-[:PRODUCES_ARTIFACT]->(a:Artifact)
        RETURN count(DISTINCT r) AS total_runs,
               sum(r.total_tokens) AS total_tokens,
               count(DISTINCT ce) AS total_executions,
               count(DISTINCT e) AS total_errors,
               count(DISTINCT a) AS total_artifacts,
               avg(r.health_score) AS avg_health
        """,
        params,
    )
    if not result:
        return {"total_runs": 0, "total_tokens": 0, "total_executions": 0, "total_errors": 0, "total_artifacts": 0, "avg_health": 0}
    row = result[0]
    return {
        "total_runs": row.get("total_runs", 0),
        "total_tokens": row.get("total_tokens", 0) or 0,
        "total_executions": row.get("total_executions", 0),
        "total_errors": row.get("total_errors", 0),
        "total_artifacts": row.get("total_artifacts", 0),
        "avg_health": round(row.get("avg_health", 0) or 0, 1),
    }


@router.get("/timeline")
async def get_timeline(request: Request):
    """Get weekly aggregated run data for timeline charts."""
    user_id = _get_optional_user_id(request)
    if user_id:
        match = "MATCH (r:Run {user_id: $user_id})"
        params = {"user_id": user_id}
    else:
        match = "MATCH (r:Run)"
        params = {}

    result = await run_query(
        f"""
        {match}
        WHERE r.started_at IS NOT NULL
        WITH r, date(r.started_at) AS d
        WITH r, d, date.truncate('week', d) AS week_start
        RETURN toString(week_start) AS week,
               count(r) AS run_count,
               sum(r.total_tokens) AS token_count,
               sum(CASE WHEN r.status <> 'completed' THEN 1 ELSE 0 END) AS error_count
        ORDER BY week
        """,
        params,
    )
    return result or []


@router.get("/agent-health")
async def get_agent_health(
    request: Request,
    project: str = Query(None, description="Filter by project name"),
):
    """Get the 6-dimension DS agent health metrics."""
    user_id = _get_optional_user_id(request)
    return await compute_agent_health(user_id, project)


@router.get("/projects")
async def get_projects(request: Request):
    """List all projects with stats."""
    user_id = _get_optional_user_id(request)
    if user_id:
        match = "MATCH (p:Project {user_id: $user_id})"
        params = {"user_id": user_id}
    else:
        match = "MATCH (p:Project)"
        params = {}

    result = await run_query(
        f"""
        {match}
        OPTIONAL MATCH (p)-[:HAS_RUN]->(r:Run)
        OPTIONAL MATCH (r)-[:REFERENCES_CONCEPT]->(c:Concept)
        RETURN p.name AS name, p.id AS id,
               count(DISTINCT r) AS run_count,
               p.health_score AS health_score,
               collect(DISTINCT c.name)[..5] AS top_concepts
        ORDER BY run_count DESC
        """,
        params,
    )
    return result or []


@router.get("/trends")
async def get_trends(request: Request):
    """Get trend data: library usage, error patterns, model performance."""
    user_id = _get_optional_user_id(request)
    if user_id:
        run_match = "MATCH (r:Run {user_id: $user_id})"
        params = {"user_id": user_id}
    else:
        run_match = "MATCH (r:Run)"
        params = {}

    # Library/concept usage
    concept_trends = await run_query(
        f"""
        {run_match}-[:REFERENCES_CONCEPT]->(c:Concept)
        RETURN c.name AS concept, c.category AS category, count(DISTINCT r) AS run_count
        ORDER BY run_count DESC
        LIMIT 20
        """,
        params,
    )

    # Model usage
    model_trends = await run_query(
        f"""
        {run_match}
        WHERE r.model IS NOT NULL AND r.model <> ''
        RETURN r.model AS model, count(r) AS count,
               avg(r.total_tokens) AS avg_tokens,
               avg(r.total_rounds) AS avg_rounds
        ORDER BY count DESC
        """,
        params,
    )

    # Error types
    error_types = await run_query(
        f"""
        {run_match}-[:ENCOUNTERS_ERROR]->(e:Error)
        RETURN e.error_type AS error_type, count(e) AS count,
               toFloat(sum(CASE WHEN e.resolved THEN 1 ELSE 0 END)) / count(e) AS resolution_rate
        ORDER BY count DESC
        LIMIT 10
        """,
        params,
    )

    return {
        "concept_usage": concept_trends or [],
        "model_usage": model_trends or [],
        "error_types": error_types or [],
    }


@router.get("/concepts/network")
async def get_concept_network(request: Request):
    """Get concept co-occurrence network across runs."""
    user_id = _get_optional_user_id(request)
    if user_id:
        run_match = "MATCH (r:Run {user_id: $user_id})"
        params = {"user_id": user_id}
    else:
        run_match = "MATCH (r:Run)"
        params = {}

    nodes = await run_query(
        f"""
        {run_match}-[:REFERENCES_CONCEPT]->(c:Concept)
        RETURN c.name AS name, c.category AS category, c.frequency AS frequency,
               count(DISTINCT r) AS run_count
        ORDER BY run_count DESC
        LIMIT 30
        """,
        params,
    )

    edges = await run_query(
        f"""
        {run_match}-[:REFERENCES_CONCEPT]->(c1:Concept)
        MATCH (r)-[:REFERENCES_CONCEPT]->(c2:Concept)
        WHERE c1.name < c2.name
        RETURN c1.name AS source, c2.name AS target, count(r) AS weight
        ORDER BY weight DESC
        LIMIT 50
        """,
        params,
    )

    return {"nodes": nodes or [], "edges": edges or []}


@router.get("/projects/compare")
async def compare_projects(request: Request):
    """Compare stats across projects."""
    user_id = _get_optional_user_id(request)
    if user_id:
        project_match = "MATCH (p:Project {user_id: $user_id})"
        params = {"user_id": user_id}
    else:
        project_match = "MATCH (p:Project)"
        params = {}

    result = await run_query(
        f"""
        {project_match}-[:HAS_RUN]->(r:Run)
        OPTIONAL MATCH (r)-[:ENCOUNTERS_ERROR]->(e:Error)
        OPTIONAL MATCH (r)-[:HAS_ROUND]->(:Round)-[:HAS_EXECUTION]->(ce:CodeExecution)
        RETURN p.name AS project,
               count(DISTINCT r) AS runs,
               sum(r.total_tokens) AS total_tokens,
               avg(r.total_tokens) AS avg_tokens_per_run,
               count(DISTINCT e) AS total_errors,
               count(DISTINCT ce) AS total_executions,
               toFloat(sum(CASE WHEN ce.success THEN 1 ELSE 0 END)) / CASE WHEN count(ce) > 0 THEN count(ce) ELSE 1 END AS code_success_rate
        ORDER BY runs DESC
        """,
        params,
    )
    return result or []
