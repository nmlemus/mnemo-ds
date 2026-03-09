"""Hybrid retriever: vector similarity + fulltext search."""
from db.neo4j import run_query

RETRIEVAL_QUERY = """
CALL db.index.vector.queryNodes('message_embedding', $top_k, $embedding)
YIELD node AS m, score
MATCH (m)<-[:HAS_MESSAGE]-(r:Run {user_id: $user_id})
OPTIONAL MATCH (r)-[:REFERENCES_CONCEPT]->(c:Concept)
RETURN m.content AS text,
       m.role AS role,
       m.turn_number AS turn,
       r.id AS run_id,
       r.project AS project,
       collect(DISTINCT c.name) AS concepts,
       score
ORDER BY score DESC
LIMIT $top_k
"""

FULLTEXT_QUERY = """
CALL db.index.fulltext.queryNodes('message_fulltext', $query) YIELD node AS m, score
MATCH (m)<-[:HAS_MESSAGE]-(r:Run {user_id: $user_id})
OPTIONAL MATCH (r)-[:REFERENCES_CONCEPT]->(c:Concept)
RETURN m.content AS text,
       m.role AS role,
       m.turn_number AS turn,
       r.id AS run_id,
       r.project AS project,
       collect(DISTINCT c.name) AS concepts,
       score
ORDER BY score DESC
LIMIT $top_k
"""


async def vector_search(
    embedding: list[float],
    user_id: str,
    top_k: int = 10,
    project_id: str | None = None,
) -> list[dict]:
    params = {"embedding": embedding, "user_id": user_id, "top_k": top_k}
    try:
        results = await run_query(RETRIEVAL_QUERY, params)
        if project_id:
            results = [r for r in results if r.get("project") == project_id]
        return results
    except Exception:
        return []


async def fulltext_search(
    query: str,
    user_id: str,
    top_k: int = 10,
) -> list[dict]:
    try:
        return await run_query(FULLTEXT_QUERY, {"query": query, "user_id": user_id, "top_k": top_k})
    except Exception:
        return []
