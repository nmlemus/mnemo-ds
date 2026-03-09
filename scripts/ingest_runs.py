#!/usr/bin/env python3
"""Bulk ingest DSAgent runs from a workspace directory."""
import argparse
import asyncio
import sys
from pathlib import Path

# Add backend to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from ingestion.parser import parse_events_jsonl
from ingestion.graph_writer import write_run_to_graph, write_concepts_to_graph
from ingestion.extractor import extract_entities
from ingestion.embedder import generate_and_store_embeddings, generate_concept_embeddings
from graph.schema import init_schema


async def ingest_run(events_file: str, user_id: str, project_name: str):
    """Ingest a single events.jsonl file."""
    print(f"  Parsing {events_file}...")
    run = parse_events_jsonl(events_file)
    print(f"  Run: {run.run_id}, {run.total_rounds} rounds, {run.total_tokens} tokens, {len(run.code_executions)} code executions")

    print(f"  Writing to Neo4j...")
    await write_run_to_graph(run, user_id, project_name)

    print(f"  Extracting concepts...")
    message_dicts = [{"role": m["role"], "content": m["content"]} for m in run.messages if m.get("content", "").strip()]
    code_blocks = [ce.code for ce in run.code_executions if ce.code]
    entities = await extract_entities(message_dicts, code_blocks)

    message_ids = [f"m_{run.run_id[:8]}_{i}" for i in range(len(run.messages))]
    await write_concepts_to_graph(
        entities.get("concepts", []),
        entities.get("relationships", []),
        run.id,
        message_ids,
    )

    print(f"  Generating embeddings...")
    embed_messages = [
        {"id": f"m_{run.run_id[:8]}_{i}", "content": m["content"]}
        for i, m in enumerate(run.messages)
        if m.get("content") and len(m["content"].strip()) > 10
    ]
    await generate_and_store_embeddings(embed_messages)
    await generate_concept_embeddings(entities.get("concepts", []))

    print(f"  Done: {len(entities.get('concepts', []))} concepts extracted")
    return run.id


async def main():
    parser = argparse.ArgumentParser(description="Bulk ingest DSAgent runs")
    parser.add_argument("--workspace", required=True, help="Path to DSAgent workspace directory")
    parser.add_argument("--user-id", default="local-user", help="User ID for graph nodes")
    parser.add_argument("--project", default="DSAgent", help="Project name")
    args = parser.parse_args()

    workspace = Path(args.workspace)
    runs_dir = workspace / "runs"

    if not runs_dir.exists():
        print(f"Error: {runs_dir} does not exist")
        sys.exit(1)

    # Find all events.jsonl files
    events_files = sorted(runs_dir.glob("*/logs/events.jsonl"))
    if not events_files:
        print(f"No events.jsonl files found in {runs_dir}")
        sys.exit(1)

    print(f"Found {len(events_files)} runs to ingest")

    # Initialize schema
    print("Initializing Neo4j schema...")
    await init_schema()

    # Ingest each run
    ingested = 0
    for events_file in events_files:
        run_id = events_file.parent.parent.name
        print(f"\n[{ingested + 1}/{len(events_files)}] Ingesting run: {run_id}")
        try:
            await ingest_run(str(events_file), args.user_id, args.project)
            ingested += 1
        except Exception as e:
            print(f"  ERROR: {e}")

    from db.neo4j import close_neo4j_driver
    await close_neo4j_driver()

    print(f"\nDone! Ingested {ingested}/{len(events_files)} runs.")


if __name__ == "__main__":
    asyncio.run(main())
