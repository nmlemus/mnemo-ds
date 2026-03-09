"""Graph API routes: run graph, project graph, concept subgraph, run timeline."""
from fastapi import APIRouter, HTTPException, Query
from db.neo4j import run_query
from graph import queries

router = APIRouter(prefix="/graph", tags=["graph"])

NODE_COLORS = {
    "Run": "#6366f1",        # Indigo
    "Round": "#8b5cf6",      # Purple
    "Message": "#3b82f6",    # Blue
    "LLMCall": "#f97316",    # Orange
    "CodeExecution": "#10b981",  # Green
    "ToolCall": "#14b8a6",   # Teal
    "Plan": "#ec4899",       # Pink
    "PlanStep": "#ec4899",   # Pink
    "Artifact": "#eab308",   # Yellow
    "Error": "#ef4444",      # Red
    "Dataset": "#06b6d4",    # Cyan
    "Model": "#d946ef",      # Fuchsia
    "Concept": "#8b5cf6",    # Purple
    "Project": "#06b6d4",    # Cyan
}


def _build_sigma_graph(raw_nodes: list[dict], raw_edges: list[dict], type_filter: list[str] | None = None):
    """Convert raw query results into sigma.js-compatible format."""
    nodes = []
    seen_ids = set()
    for node in raw_nodes:
        if node is None:
            continue
        nid = node.get("id")
        if not nid or nid in seen_ids:
            continue
        ntype = node.get("type", "Unknown")
        if type_filter and ntype not in type_filter:
            continue
        seen_ids.add(nid)
        nodes.append({
            "id": str(nid),
            "label": str(node.get("label", nid))[:50],
            "type": ntype,
            "color": NODE_COLORS.get(ntype, "#94a3b8"),
            "size": 12 if ntype in ("Run", "Project") else 8 if ntype == "Round" else 6,
            **node.get("properties", {}),
        })

    edges = []
    for i, edge in enumerate(raw_edges):
        if edge is None:
            continue
        src = str(edge.get("source", ""))
        tgt = str(edge.get("target", ""))
        if src in seen_ids and tgt in seen_ids:
            edges.append({
                "id": f"e_{i}",
                "source": src,
                "target": tgt,
                "type": edge.get("type", "RELATED"),
                "label": edge.get("type", ""),
            })

    return {"nodes": nodes, "edges": edges}


@router.get("/run/{run_id}")
async def get_run_graph(
    run_id: str,
    types: str = Query(None, description="Comma-separated node types to include"),
):
    """Get the full graph for a run in sigma.js format."""
    params = {"run_id": run_id}

    node_result = await run_query(queries.RUN_GRAPH, params)
    edge_result = await run_query(queries.RUN_EDGES, params)

    if not node_result:
        raise HTTPException(404, "Run not found")

    row = node_result[0]
    all_nodes = []
    for key in ("runs", "rounds", "llm_calls", "code_executions", "tool_calls",
                "plans", "errors", "artifacts", "concepts", "messages"):
        all_nodes.extend(row.get(key, []))

    all_edges = edge_result[0].get("edges", []) if edge_result else []
    type_filter = types.split(",") if types else None

    return _build_sigma_graph(all_nodes, all_edges, type_filter)


@router.get("/project/{project_name}")
async def get_project_graph(project_name: str):
    """Get cross-run graph for a project."""
    params = {"project_name": project_name}
    result = await run_query(queries.PROJECT_GRAPH, params)

    if not result:
        raise HTTPException(404, "Project not found")

    row = result[0]
    all_nodes = [row["project"]] + row.get("runs", []) + row.get("concepts", []) + row.get("errors", [])

    edges = []
    project_id = row["project"]["id"]
    for r in row.get("runs", []):
        if r:
            edges.append({"source": project_id, "target": r["id"], "type": "HAS_RUN"})

    concept_edges = await run_query(
        """
        MATCH (p:Project {name: $project_name})-[:HAS_RUN]->(r:Run)-[:REFERENCES_CONCEPT]->(c:Concept)
        RETURN r.id AS source, c.name AS target, 'REFERENCES_CONCEPT' AS type
        """,
        params,
    )
    edges.extend(concept_edges)

    return _build_sigma_graph(all_nodes, edges)


@router.get("/concept/{concept_name}")
async def get_concept_subgraph(concept_name: str):
    """Get subgraph of all runs referencing a concept."""
    result = await run_query(queries.CONCEPT_SUBGRAPH, {"concept_name": concept_name})
    if not result:
        raise HTTPException(404, "Concept not found")

    row = result[0]
    concept_node = dict(row["c"])
    concept_node["type"] = "Concept"
    concept_node["id"] = concept_name
    concept_node["label"] = concept_name

    nodes = [concept_node]
    edges = []

    for r in row.get("runs", []):
        if r:
            r_dict = dict(r)
            r_dict["type"] = "Run"
            r_dict["label"] = r_dict.get("id", "")
            nodes.append(r_dict)
            edges.append({"source": r_dict["id"], "target": concept_name, "type": "REFERENCES_CONCEPT"})

    for c2 in row.get("related_concepts", []):
        if c2:
            c2_dict = dict(c2)
            c2_dict["type"] = "Concept"
            c2_dict["id"] = c2_dict.get("name", "")
            c2_dict["label"] = c2_dict.get("name", "")
            nodes.append(c2_dict)
            edges.append({"source": concept_name, "target": c2_dict["id"], "type": "RELATED_TO"})

    return _build_sigma_graph(nodes, edges)


@router.get("/run/{run_id}/timeline")
async def get_run_timeline(run_id: str):
    """Get round-by-round timeline of a run."""
    params = {"run_id": run_id}
    timeline = await run_query(queries.RUN_TIMELINE, params)

    # Get run metadata
    run_info = await run_query(
        """
        MATCH (r:Run {id: $run_id})
        OPTIONAL MATCH (r)-[:HAS_PLAN]->(p:Plan)
        RETURN r.user_message AS user_message,
               r.model AS model,
               r.intent AS intent,
               r.status AS status,
               r.total_tokens AS total_tokens,
               collect(DISTINCT {id: p.id, total_steps: p.total_steps, completed_steps: p.completed_steps, raw_text: left(p.raw_text, 1000)}) AS plans
        """,
        params,
    )

    return {
        "run_id": run_id,
        "run_info": run_info[0] if run_info else {},
        "rounds": timeline or [],
    }
