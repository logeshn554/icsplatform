"""Central configuration for the customer success platform."""
from __future__ import annotations

from typing import Optional

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file="backend/.env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # ── App ──────────────────────────────────────────────────────────────────
    app_name: str = "NexaAssist"
    app_version: str = "2.0.0"
    environment: str = "development"
    frontend_url: str = "http://localhost:3000"
    api_prefix: str = "/api"
    log_level: str = "INFO"
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])

    # ── AI Gateway (OpenAI-compatible) ──────────────────────────────────────
    navigate_api_key: str = Field(default="", alias="NAVIGATE_API_KEY")
    navigate_api_base: str = Field(default="https://apidev.navigatelabsai.com/v1", alias="NAVIGATE_API_BASE")

    # ── Model names ───────────────────────────────────────────────────────────
    model_primary: str = "gemini-2.5-flash"
    model_secondary: str = "gpt-4.1-nano"
    model_embedding: str = "text-embedding-3-small"
    model_stt: str = "whisper-1"
    model_tts: str = "gpt-4o-mini-tts"
    model_image: str = "imagen-3.0-generate-002"

    # ── Database ─────────────────────────────────────────────────────────────
    database_url: str = Field(
        default="sqlite+aiosqlite:///./backend/nexaassist.db",
        alias="DATABASE_URL",
    )

    # ── Qdrant ───────────────────────────────────────────────────────────────
    qdrant_url: Optional[str] = Field(default=None, alias="QDRANT_URL")
    qdrant_api_key: Optional[str] = Field(default=None, alias="QDRANT_API_KEY")
    qdrant_collection: str = "nexaassist_knowledge"
    embedding_dim: int = 1536

    # ── Redis ─────────────────────────────────────────────────────────────────
    redis_url: Optional[str] = Field(default=None, alias="REDIS_URL")
    session_ttl: int = 3600

    # ── Security ─────────────────────────────────────────────────────────────
    secret_key: str = Field(default="change-me-in-production", alias="SECRET_KEY")
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 7
    rate_limit_per_minute: int = 120
    jwt_issuer: str = "nexaassist"
    jwt_audience: str = "nexaassist-web"

    # ── Langfuse ─────────────────────────────────────────────────────────────
    langfuse_secret_key: Optional[str] = Field(default=None, alias="LANGFUSE_SECRET_KEY")
    langfuse_public_key: Optional[str] = Field(default=None, alias="LANGFUSE_PUBLIC_KEY")
    langfuse_host: str = "https://cloud.langfuse.com"

    # ── Uploads / Knowledge ──────────────────────────────────────────────────
    upload_dir: str = Field(default="backend/uploads")
    max_upload_mb: int = 25

    @property
    def is_development(self) -> bool:
        return self.environment == "development"

    @property
    def db_url_sync(self) -> str:
        """Sync URL for Alembic."""
        if self.database_url.startswith("sqlite+aiosqlite://"):
            return self.database_url.replace("sqlite+aiosqlite://", "sqlite://")
        return self.database_url.replace("postgresql+asyncpg://", "postgresql://")

    @property
    def uses_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite+")

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
