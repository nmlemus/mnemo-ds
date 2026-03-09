"""MnemoDS FastAPI application entry point."""
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from db.neo4j import close_neo4j_driver
from db.sqlite import init_db
from graph.schema import init_schema
from auth.router import router as auth_router
from ingestion.router import router as ingestion_router
from graph.router import router as graph_router
from analytics.router import router as analytics_router
from rag.router import router as rag_router
from hooks.router import router as hooks_router
from help.router import router as help_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    os.makedirs("uploads", exist_ok=True)
    os.makedirs("data", exist_ok=True)
    init_db()
    try:
        await init_schema()
        print("Neo4j schema initialized")
    except Exception as e:
        print(f"Neo4j schema init skipped (may not be running): {e}")
    yield
    # Shutdown
    await close_neo4j_driver()


app = FastAPI(
    title="MnemoDS",
    description="Turn Data Science agent runs into knowledge",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3001", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(ingestion_router)
app.include_router(graph_router)
app.include_router(analytics_router)
app.include_router(rag_router)
app.include_router(hooks_router)
app.include_router(help_router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "mnemods"}
