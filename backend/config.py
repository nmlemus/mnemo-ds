from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # Neo4j
    neo4j_uri: str = "bolt://localhost:7688"
    neo4j_username: str = "neo4j"
    neo4j_password: str = "mnemo_dev"

    # Redis
    redis_url: str = "redis://localhost:6380/0"

    # API Keys
    anthropic_api_key: str = ""
    openai_api_key: str = ""

    # JWT
    jwt_secret: str = "change-me"
    jwt_algorithm: str = "HS256"
    jwt_expiration_hours: int = 24

    # SQLite
    sqlite_url: str = "sqlite:///./data/mnemods.db"

    # Upload
    upload_dir: str = "./uploads"
    max_upload_size_mb: int = 100

    # Hooks
    hooks_api_key: str = ""

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


@lru_cache
def get_settings() -> Settings:
    return Settings()
