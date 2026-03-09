"""
Generate embeddings using OpenAI text-embedding-3-small and upsert to Neo4j.
"""
import sys
from pathlib import Path

from openai import AsyncOpenAI

APP_ROOT = Path(__file__).resolve().parent.parent
if str(APP_ROOT) not in sys.path:
    sys.path.insert(0, str(APP_ROOT))

from db.neo4j import run_write
from config import get_settings

EMBEDDING_MODEL = "text-embedding-3-small"
EMBEDDING_DIM = 1536
BATCH_SIZE = 50


async def generate_and_store_embeddings(messages: list[dict]) -> int:
    """Generate embeddings for messages and store in Neo4j.
    messages: list of {"id": str, "content": str}
    """
    settings = get_settings()
    if not settings.openai_api_key:
        return 0

    client = AsyncOpenAI(api_key=settings.openai_api_key)
    count = 0

    for i in range(0, len(messages), BATCH_SIZE):
        batch = messages[i : i + BATCH_SIZE]
        texts = [m["content"][:8000] for m in batch]

        try:
            response = await client.embeddings.create(
                model=EMBEDDING_MODEL,
                input=texts,
            )
            for j, embedding_data in enumerate(response.data):
                msg_id = batch[j]["id"]
                embedding = embedding_data.embedding
                await run_write(
                    "MATCH (m:Message {id: $id}) SET m.embedding = $embedding",
                    {"id": msg_id, "embedding": embedding},
                )
                count += 1
        except Exception as e:
            print(f"Embedding error for batch {i}: {e}")
            continue

    return count


async def generate_concept_embeddings(concepts: list[dict]) -> int:
    """Generate embeddings for concept nodes."""
    settings = get_settings()
    if not settings.openai_api_key or not concepts:
        return 0

    client = AsyncOpenAI(api_key=settings.openai_api_key)
    count = 0

    texts = [
        f"{c['name']}: {c.get('context', c.get('category', ''))}" for c in concepts
    ]

    try:
        response = await client.embeddings.create(
            model=EMBEDDING_MODEL,
            input=texts[:BATCH_SIZE],
        )
        for j, embedding_data in enumerate(response.data):
            name = concepts[j]["name"]
            embedding = embedding_data.embedding
            await run_write(
                "MATCH (c:Concept {name: $name}) SET c.embedding = $embedding",
                {"name": name, "embedding": embedding},
            )
            count += 1
    except Exception as e:
        print(f"Concept embedding error: {e}")

    return count
