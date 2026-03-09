"""RAG API routes."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from auth.utils import get_current_user
from rag.chain import rag_query

router = APIRouter(prefix="/rag", tags=["rag"])


class QueryRequest(BaseModel):
    query: str
    project_id: str | None = None
    top_k: int = 10


@router.post("/query")
async def query_rag(req: QueryRequest, user=Depends(get_current_user)):
    """Query the DS knowledge graph using natural language."""
    result = await rag_query(
        query=req.query,
        user_id=user["id"],
        project_id=req.project_id,
        top_k=req.top_k,
    )
    return result
