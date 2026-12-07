"""Core configuration module for the FastAPI application."""

from typing import List, Optional

from pydantic_settings import BaseSettings, SettingsConfigDict

# Development-only signing key. validate_runtime_settings() refuses it in production.
INSECURE_DEV_JWT_SECRET = "dev-only-insecure-jwt-secret-change-me"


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

    # CORS — explicit origins only. A wildcard is incompatible with credentialed requests
    # and is rejected in production by validate_runtime_settings().
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ]
    CORS_ALLOW_CREDENTIALS: bool = True
    CORS_ALLOW_METHODS: List[str] = ["*"]
    CORS_ALLOW_HEADERS: List[str] = ["*"]

    # Rate Limiting (Requests per minute per client IP)
    RATE_LIMIT_PER_MINUTE: int = 300
    RATE_LIMIT_ENABLED: bool = True
    # Set to share rate-limit counters across workers/replicas, e.g. redis://redis:6379/0
    REDIS_URL: Optional[str] = None

    # Logging & Telemetry
    LOG_FORMAT: str = "text"  # "text" or "json"
    LOG_LEVEL: str = "INFO"

    # Scheduled Ingestion & Rescoring Job
    SCHEDULER_ENABLED: bool = True
    SCHEDULER_INTERVAL_HOURS: int = 24

    # Application session tokens (issued by this API after a password or SSO login)
    JWT_SECRET_KEY: str = INSECURE_DEV_JWT_SECRET
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    APP_TOKEN_ISSUER: str = "edi-semv-auditor-api"
    APP_TOKEN_AUDIENCE: str = "edi-semv-auditor-web"

    # Government SSO (OpenID Connect authorization-code flow: e-Pramaan / Jan Parichay / Keycloak).
    # SSO is enabled only when every value below is set; see sso_enabled.
    OIDC_PROVIDER_NAME: str = "Government SSO"
    OIDC_ISSUER: Optional[str] = None
    OIDC_CLIENT_ID: Optional[str] = None
    OIDC_CLIENT_SECRET: Optional[str] = None
    OIDC_AUTHORIZATION_ENDPOINT: Optional[str] = None
    OIDC_TOKEN_ENDPOINT: Optional[str] = None
    OIDC_JWKS_URI: Optional[str] = None
    OIDC_REDIRECT_URI: str = "http://localhost:3000/login/sso"
    OIDC_SCOPES: str = "openid email profile"

    # Demo accounts. When enabled (never in production) the backend seeds the demo users
    # listed in backend/services/user_service.py with this password at startup.
    SEED_DEMO_USERS: bool = True
    DEMO_USER_PASSWORD: str = "Auditor@2026"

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

    @property
    def sso_enabled(self) -> bool:
        return all(
            (
                self.OIDC_ISSUER,
                self.OIDC_CLIENT_ID,
                self.OIDC_CLIENT_SECRET,
                self.OIDC_AUTHORIZATION_ENDPOINT,
                self.OIDC_TOKEN_ENDPOINT,
                self.OIDC_JWKS_URI,
            )
        )

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in ("production", "prod")


def validate_runtime_settings(cfg: "Settings") -> List[str]:
    """Return a list of configuration problems that make the deployment unsafe for production.

    In production the app refuses to start if any are found; elsewhere they are logged as warnings.
    """
    problems: List[str] = []
    if cfg.JWT_SECRET_KEY == INSECURE_DEV_JWT_SECRET or len(cfg.JWT_SECRET_KEY) < 32:
        problems.append("JWT_SECRET_KEY is the built-in development key or shorter than 32 characters.")
    if "*" in cfg.CORS_ORIGINS:
        problems.append("CORS_ORIGINS contains '*', which must not be combined with credentialed requests.")
    if cfg.SEED_DEMO_USERS:
        problems.append("SEED_DEMO_USERS is enabled; demo accounts with a shared known password would be created.")
    return problems


settings = Settings()
