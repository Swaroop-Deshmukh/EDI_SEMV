"""Core configuration module for the FastAPI application."""

from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env file."""

    APP_NAME: str = "AI Public Procurement Auditor API"
    APP_VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    # Database
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/procurement_db"
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_POOL_TIMEOUT: int = 30

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://127.0.0.1:3000", "*"]
    CORS_ALLOW_CREDENTIALS: bool = True
    CORS_ALLOW_METHODS: List[str] = ["*"]
    CORS_ALLOW_HEADERS: List[str] = ["*"]

    # Rate Limiting (Requests per minute per client IP)
    RATE_LIMIT_PER_MINUTE: int = 300
    RATE_LIMIT_ENABLED: bool = True

    # Logging & Telemetry
    LOG_FORMAT: str = "text"  # "text" or "json"
    LOG_LEVEL: str = "INFO"

    # Scheduled Ingestion & Rescoring Job
    SCHEDULER_ENABLED: bool = True
    SCHEDULER_INTERVAL_HOURS: int = 24

    # Security & Authentication (OIDC / JWT)
    AUTH_PROVIDER: str = "local_jwt"  # "local_jwt" or "keycloak_oidc"
    JWT_SECRET_KEY: str = "assam-procurement-auditor-secret-key-phase7"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    OIDC_ISSUER: str = "https://sso.assam.gov.in/auth/realms/procurement"
    OIDC_AUDIENCE: str = "procurement-auditor-api"
    OIDC_JWKS_URI: str = "https://sso.assam.gov.in/auth/realms/procurement/protocol/openid-connect/certs"

    # Evidence File Upload Security Constraints
    MAX_EVIDENCE_FILE_SIZE_BYTES: int = 10 * 1024 * 1024  # 10MB limit
    ALLOWED_EVIDENCE_MIME_TYPES: List[str] = [
        "application/pdf",
        "image/png",
        "image/jpeg",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "text/csv",
    ]

    # Machine Learning Artifacts
    MODEL_PATH: str = "models/isolation_forest.joblib"
    MODEL_META_PATH: str = "models/isolation_forest_meta.json"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
