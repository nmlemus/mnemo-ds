"""GraphRAG chain: takes a query, retrieves context, generates answer."""
from anthropic import AsyncAnthropic
from openai import AsyncOpenAI
from rag.retriever import vector_search, fulltext_search
from config import get_settings

SYSTEM_PROMPT = """You are MnemoDS Assistant, an AI that answers questions about Data Science agent runs stored in a knowledge graph.

You have access to retrieved run data including code executions, LLM calls, plan steps, artifacts, and concept information from DSAgent runs.

Answer the user's question based on the provided context. Be specific, cite run IDs when relevant, and mention specific libraries, algorithms, metrics, or datasets found in the data.

If the context doesn't contain enough information to answer, say so clearly."""


async def rag_query(
    query: str,
    user_id: str,
    project_id: str | None = None,
    top_k: int = 10,
) -> dict:
    """Execute a RAG query: embed -> retrieve -> generate."""
    settings = get_settings()
    sources = []
    cypher_used = ""

    if settings.openai_api_key:
        openai_client = AsyncOpenAI(api_key=settings.openai_api_key)
        try:
            embed_response = await openai_client.embeddings.create(
                model="text-embedding-3-small",
                input=query,
            )
            embedding = embed_response.data[0].embedding
            sources = await vector_search(embedding, user_id, top_k, project_id)
            cypher_used = "vector_search (message_embedding index)"
        except Exception:
            pass

    if not sources:
        sources = await fulltext_search(query, user_id, top_k)
        cypher_used = "fulltext_search (message_fulltext index)"

    context_parts = []
    for s in sources[:top_k]:
        entry = f"[Run: {s.get('run_id', '?')}, Project: {s.get('project', '?')}]\n"
        entry += f"Role: {s.get('role', '?')}\n"
        entry += f"Content: {s.get('text', '')[:500]}\n"
        concepts = s.get("concepts", [])
        if concepts:
            entry += f"Concepts: {', '.join(concepts)}\n"
        context_parts.append(entry)

    context = "\n---\n".join(context_parts) if context_parts else "No relevant context found."

    if not settings.anthropic_api_key:
        return {
            "answer": "Anthropic API key not configured. Cannot generate answers.",
            "sources": sources,
            "cypher_used": cypher_used,
        }

    client = AsyncAnthropic(api_key=settings.anthropic_api_key)
    try:
        response = await client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=1500,
            system=SYSTEM_PROMPT,
            messages=[
                {
                    "role": "user",
                    "content": f"Context from knowledge graph:\n{context}\n\nQuestion: {query}",
                }
            ],
        )
        answer = response.content[0].text
    except Exception as e:
        answer = f"Error generating response: {str(e)}"

    return {
        "answer": answer,
        "sources": [
            {
                "run_id": s.get("run_id"),
                "project": s.get("project"),
                "turn": s.get("turn"),
                "text": s.get("text", "")[:200],
                "score": s.get("score", 0),
            }
            for s in sources[:5]
        ],
        "cypher_used": cypher_used,
    }
