from sqlalchemy import create_engine, Column, String, DateTime, Integer, Boolean, Text
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from datetime import datetime, timezone
from config import get_settings
import uuid


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    username = Column(String, unique=True, nullable=False, index=True)
    email = Column(String, unique=True, nullable=False, index=True)
    hashed_password = Column(String, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    is_active = Column(Boolean, default=True)


class IngestionJob(Base):
    __tablename__ = "ingestion_jobs"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, nullable=False, index=True)
    file_name = Column(String, nullable=False)
    project_name = Column(String, nullable=False)
    status = Column(String, default="queued")  # queued, processing, completed, failed
    progress = Column(Integer, default=0)
    run_ids = Column(String, default="")  # comma-separated
    error_message = Column(String, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    completed_at = Column(DateTime, nullable=True)


class HookEvent(Base):
    __tablename__ = "hook_events"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    source_app = Column(String, default="dsagent", index=True)
    session_id = Column(String, nullable=True, index=True)
    hook_event_type = Column(String, nullable=False, index=True)
    tool_name = Column(String, nullable=True)
    payload_json = Column(Text, nullable=True)
    summary = Column(String, nullable=True)
    model_name = Column(String, nullable=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    processed = Column(Boolean, default=False)


def get_engine():
    settings = get_settings()
    return create_engine(settings.sqlite_url, echo=False)


def init_db():
    engine = get_engine()
    Base.metadata.create_all(engine)


def get_session_factory():
    engine = get_engine()
    return sessionmaker(bind=engine)


def get_db_session():
    factory = get_session_factory()
    session = factory()
    try:
        yield session
    finally:
        session.close()
