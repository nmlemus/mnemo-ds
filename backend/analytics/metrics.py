"""Compute DS agent health scores from graph data."""
from db.neo4j import run_query


async def compute_agent_health(user_id: str | None, project_name: str | None = None) -> dict:
    """Compute 6 DS-specific health dimensions from Neo4j graph data."""
    conditions = []
    params: dict = {}
    if user_id:
        conditions.append("r.user_id = $user_id")
        params["user_id"] = user_id
    if project_name:
        conditions.append("r.project = $project_name")
        params["project_name"] = project_name
    run_filter = ("WHERE " + " AND ".join(conditions)) if conditions else ""

    # Get run IDs
    runs = await run_query(
        f"MATCH (r:Run) {run_filter} RETURN collect(r.id) AS ids", params
    )
    run_ids = runs[0]["ids"] if runs else []
    if not run_ids:
        fallback = await run_query("MATCH (r:Run) RETURN collect(r.id) AS ids", {})
        run_ids = fallback[0]["ids"] if fallback else []
    if not run_ids:
        return _empty_health()

    params["run_ids"] = run_ids

    # 1. Code Success Rate (25%)
    code_result = await run_query(
        """
        MATCH (r:Run)-[:HAS_ROUND]->(:Round)-[:HAS_EXECUTION]->(ce:CodeExecution)
        WHERE r.id IN $run_ids
        WITH count(ce) AS total, sum(CASE WHEN ce.success THEN 1 ELSE 0 END) AS success
        RETURN CASE WHEN total > 0 THEN toFloat(success) / total ELSE 0.0 END AS rate, total
        """,
        params,
    )
    code_success = code_result[0]["rate"] if code_result and code_result[0]["rate"] else 0.0
    total_executions = code_result[0]["total"] if code_result else 0

    # 2. Plan Completion (20%)
    plan_result = await run_query(
        """
        MATCH (r:Run)-[:HAS_PLAN]->(p:Plan)
        WHERE r.id IN $run_ids
        WITH sum(p.total_steps) AS total, sum(p.completed_steps) AS completed
        RETURN CASE WHEN total > 0 THEN toFloat(completed) / total ELSE 0.75 END AS rate
        """,
        params,
    )
    plan_completion = plan_result[0]["rate"] if plan_result and plan_result[0]["rate"] is not None else 0.75

    # 3. LLM Efficiency (15%)
    token_result = await run_query(
        """
        MATCH (r:Run) WHERE r.id IN $run_ids
        RETURN avg(r.total_tokens) AS avg_tokens
        """,
        params,
    )
    avg_tokens = token_result[0]["avg_tokens"] if token_result and token_result[0]["avg_tokens"] else 0
    llm_efficiency = max(0.0, min(1.0, 1.0 - (avg_tokens / 200000))) if avg_tokens else 0.5

    # 4. Error Recovery (15%)
    error_result = await run_query(
        """
        MATCH (r:Run)-[:ENCOUNTERS_ERROR]->(e:Error)
        WHERE r.id IN $run_ids
        WITH count(e) AS total, sum(CASE WHEN e.resolved THEN 1 ELSE 0 END) AS resolved
        RETURN CASE WHEN total > 0 THEN toFloat(resolved) / total ELSE 0.0 END AS rate, total
        """,
        params,
    )
    error_recovery = error_result[0]["rate"] if error_result and error_result[0]["rate"] else 0.0
    total_errors = error_result[0]["total"] if error_result else 0

    # 5. Artifact Production (15%)
    artifact_result = await run_query(
        """
        MATCH (r:Run) WHERE r.id IN $run_ids
        OPTIONAL MATCH (r)-[:PRODUCES_ARTIFACT]->(a:Artifact)
        WITH r, count(a) AS artifacts
        WITH count(r) AS total_runs,
             sum(CASE WHEN artifacts > 0 THEN 1 ELSE 0 END) AS runs_with_artifacts
        RETURN CASE WHEN total_runs > 0 THEN toFloat(runs_with_artifacts) / total_runs ELSE 0.0 END AS rate
        """,
        params,
    )
    artifact_production = artifact_result[0]["rate"] if artifact_result and artifact_result[0]["rate"] else 0.0

    # 6. Answer Quality (10%)
    answer_result = await run_query(
        """
        MATCH (r:Run) WHERE r.id IN $run_ids
        WITH count(r) AS total,
             sum(CASE WHEN r.status = 'completed' THEN 1 ELSE 0 END) AS completed
        RETURN CASE WHEN total > 0 THEN toFloat(completed) / total ELSE 0.0 END AS rate
        """,
        params,
    )
    answer_quality = answer_result[0]["rate"] if answer_result and answer_result[0]["rate"] else 0.0

    # Overall health score (weighted)
    overall = (
        code_success * 0.25
        + plan_completion * 0.20
        + llm_efficiency * 0.15
        + error_recovery * 0.15
        + artifact_production * 0.15
        + answer_quality * 0.10
    ) * 100

    return {
        "code_success_rate": round(code_success, 3),
        "plan_completion": round(plan_completion, 3),
        "llm_efficiency": round(llm_efficiency, 3),
        "error_recovery_rate": round(error_recovery, 3),
        "artifact_production": round(artifact_production, 3),
        "answer_quality": round(answer_quality, 3),
        "overall_health": round(overall, 1),
        "total_runs": len(run_ids),
        "total_executions": total_executions,
        "total_errors": total_errors,
    }


def _empty_health() -> dict:
    return {
        "code_success_rate": 0.0,
        "plan_completion": 0.0,
        "llm_efficiency": 0.0,
        "error_recovery_rate": 0.0,
        "artifact_production": 0.0,
        "answer_quality": 0.0,
        "overall_health": 0.0,
        "total_runs": 0,
        "total_executions": 0,
        "total_errors": 0,
    }
