"""
Celery tasks orchestrating the DS ingestion pipeline: parse → extract → embed → write.
"""
import asyncio
import sys
from pathlib import Path
from celery import Celery
from datetime import datetime, timezone
from config import get_settings

APP_ROOT = Path(__file__).resolve().parent.parent
if str(APP_ROOT) not in sys.path:
    sys.path.insert(0, str(APP_ROOT))

settings = get_settings()
celery_app = Celery("mnemods", broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)


@celery_app.task(bind=True, name="ingestion.process_file")
def process_file(self, file_path: str, user_id: str, project_name: str, job_id: str):
    """Main ingestion task: parse, extract, embed, write to graph."""
    from ingestion.parser import parse_events_jsonl
    from ingestion.graph_writer import write_run_to_graph, write_concepts_to_graph
    from ingestion.extractor import extract_entities
    from ingestion.embedder import generate_and_store_embeddings, generate_concept_embeddings
    from db.sqlite import get_engine, IngestionJob
    from db.neo4j import close_neo4j_driver
    from sqlalchemy.orm import Session as DBSession

    engine = get_engine()
    loop = asyncio.new_event_loop()

    def run(coro):
        return loop.run_until_complete(coro)

    def update_job(status: str, progress: int = 0, run_ids: str = "", error: str = None):
        with DBSession(engine) as db:
            job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()
            if job:
                job.status = status
                job.progress = progress
                if run_ids:
                    job.run_ids = run_ids
                if error:
                    job.error_message = error
                if status in ("completed", "failed"):
                    job.completed_at = datetime.now(timezone.utc)
                db.commit()

    try:
        update_job("processing", 10)

        # Step 1: Parse events.jsonl
        parsed_run = parse_events_jsonl(file_path)
        update_job("processing", 30)

        # Step 2: Write structural data to Neo4j
        run(write_run_to_graph(parsed_run, user_id, project_name))
        update_job("processing", 50)

        # Step 3: Extract DS concepts
        message_dicts = [
            {"role": m["role"], "content": m["content"]}
            for m in parsed_run.messages
            if m.get("content", "").strip()
        ]
        code_blocks = [ce.code for ce in parsed_run.code_executions if ce.code]
        entities = run(extract_entities(message_dicts, code_blocks))
        update_job("processing", 70)

        # Step 4: Write concepts to graph
        message_ids = [f"m_{parsed_run.run_id[:8]}_{i}" for i in range(len(parsed_run.messages))]
        run(
            write_concepts_to_graph(
                entities.get("concepts", []),
                entities.get("relationships", []),
                parsed_run.id,
                message_ids,
            )
        )
        update_job("processing", 80)

        # Step 5: Generate embeddings
        embed_messages = [
            {"id": f"m_{parsed_run.run_id[:8]}_{i}", "content": m["content"]}
            for i, m in enumerate(parsed_run.messages)
            if m.get("content") and len(m["content"].strip()) > 10
        ]
        run(generate_and_store_embeddings(embed_messages))
        run(generate_concept_embeddings(entities.get("concepts", [])))
        update_job("processing", 95)

        # Done
        update_job("completed", 100, run_ids=parsed_run.id)
        return {"run_id": parsed_run.id, "rounds": parsed_run.total_rounds, "tokens": parsed_run.total_tokens}

    except Exception as e:
        update_job("failed", error=str(e))
        raise
    finally:
        try:
            run(close_neo4j_driver())
        except Exception:
            pass
        # Don't close the loop — let it be reused by the worker process
        # Closing it causes harmless but noisy httpx cleanup errors
