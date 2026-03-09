"""
Ingestion API routes: upload events.jsonl, job status, run listing.
"""
import os
import uuid
from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException
from db.sqlite import get_db_session, IngestionJob
from auth.utils import get_current_user
from config import get_settings
from ingestion.tasks import process_file

router = APIRouter(prefix="/ingest", tags=["ingestion"])


@router.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    project_name: str = Form("Default"),
    user=Depends(get_current_user),
    db=Depends(get_db_session),
):
    """Upload a DSAgent events.jsonl file for ingestion."""
    if not file.filename or not file.filename.endswith(".jsonl"):
        raise HTTPException(400, "Only .jsonl files are accepted")

    settings = get_settings()
    os.makedirs(settings.upload_dir, exist_ok=True)

    file_id = str(uuid.uuid4())
    file_path = os.path.join(settings.upload_dir, f"{file_id}.jsonl")
    content = await file.read()

    max_size = settings.max_upload_size_mb * 1024 * 1024
    if len(content) > max_size:
        raise HTTPException(400, f"File exceeds {settings.max_upload_size_mb}MB limit")

    with open(file_path, "wb") as f:
        f.write(content)

    job = IngestionJob(
        id=file_id,
        user_id=user["id"],
        file_name=file.filename,
        project_name=project_name,
        status="queued",
    )
    db.add(job)
    db.commit()

    process_file.delay(file_path, user["id"], project_name, file_id)

    return {"job_id": file_id, "status": "queued"}


@router.get("/jobs/{job_id}")
async def get_job_status(
    job_id: str,
    user=Depends(get_current_user),
    db=Depends(get_db_session),
):
    """Get the status of an ingestion job."""
    job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()
    if not job:
        raise HTTPException(404, "Job not found")
    return {
        "job_id": job.id,
        "file_name": job.file_name,
        "project_name": job.project_name,
        "status": job.status,
        "progress": job.progress,
        "run_ids": job.run_ids.split(",") if job.run_ids else [],
        "error_message": job.error_message,
        "created_at": job.created_at.isoformat() if job.created_at else None,
        "completed_at": job.completed_at.isoformat() if job.completed_at else None,
    }


@router.get("/runs")
async def list_runs(
    user=Depends(get_current_user),
):
    """List all ingested runs from the graph."""
    from db.neo4j import run_query

    result = await run_query(
        """
        MATCH (r:Run)
        OPTIONAL MATCH (r)-[:ENCOUNTERS_ERROR]->(e:Error)
        OPTIONAL MATCH (r)-[:PRODUCES_ARTIFACT]->(a:Artifact)
        WITH r,
             count(DISTINCT e) AS error_count,
             count(DISTINCT a) AS artifact_count
        RETURN r.id AS run_id,
               r.project AS project,
               r.model AS model,
               r.status AS status,
               r.total_rounds AS rounds,
               r.total_tokens AS tokens,
               r.intent AS intent,
               r.user_message AS user_message,
               toString(r.started_at) AS started_at,
               toString(r.ended_at) AS ended_at,
               r.health_score AS health_score,
               error_count,
               artifact_count
        ORDER BY r.started_at DESC
        """,
        {},
    )
    return result or []


@router.delete("/runs/{run_id}")
async def delete_run(
    run_id: str,
    user=Depends(get_current_user),
):
    """Delete a run and all its related nodes from the graph."""
    from db.neo4j import run_write

    await run_write(
        """
        MATCH (r:Run {id: $run_id})
        OPTIONAL MATCH (r)-[*]->(n)
        DETACH DELETE r, n
        """,
        {"run_id": run_id},
    )
    return {"status": "deleted"}
