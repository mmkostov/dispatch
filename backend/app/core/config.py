import warnings
from typing import Literal, Self

from pydantic import EmailStr, PostgresDsn, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file="../.env",
        env_ignore_empty=True,
        extra="ignore",
    )

    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "Dispatch"
    ENVIRONMENT: Literal["development", "staging", "production", "test"] = "development"
    FASTAPI_ENV: Literal["development", "staging", "production", "test"] | None = "development"
    FRONTEND_HOST: str = "http://localhost:5173"

    # Security & Authentication (fail-closed defaults; opt-in via .env for local dev)
    SECRET_KEY: str = ""
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7
    ALLOW_LOCAL_AUTH: bool = False

    # Microsoft Entra ID OIDC (Production)
    ENTRA_TENANT_ID: str | None = None
    ENTRA_CLIENT_ID: str | None = None
    ENTRA_AUDIENCE: str | None = None

    # Database & Broker
    DATABASE_URL: PostgresDsn = "postgresql://postgres:dispatch_dev_password@localhost:5432/dispatch"  # type: ignore[assignment]
    REDIS_URL: str = "redis://localhost:6379/0"

    # Seed defaults (password must be provided via .env / `make setup`)
    FIRST_SUPERUSER: EmailStr = "admin@dispatch.dev"
    FIRST_SUPERUSER_PASSWORD: str = ""
    FIRST_TENANT_NAME: str = "Acme Enterprise"
    FIRST_TENANT_SLUG: str = "acme-enterprise"

    # Provider Mode: "fixture" (local, clearly badged) or "azure" (live Azure services)
    DISPATCH_PROVIDER_MODE: Literal["fixture", "azure"] = "fixture"
    LOCAL_STORAGE_PATH: str = "/tmp/dispatch-storage"
    ML_MODELS_PATH: str = "/tmp/dispatch-models"
    MLFLOW_TRACKING_URI: str = "http://localhost:5000"

    # Azure Services
    AZURE_STORAGE_ACCOUNT_URL: str | None = None
    AZURE_STORAGE_CONTAINER: str = "dispatch-documents"
    AZURE_KEYVAULT_URL: str | None = None
    AZURE_OPENAI_ENDPOINT: str | None = None
    AZURE_OPENAI_DEPLOYMENT: str = "gpt-4o"
    AZURE_OPENAI_API_VERSION: str = "2024-10-21"
    AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT: str | None = None
    APPLICATIONINSIGHTS_CONNECTION_STRING: str | None = None

    # Upload & Egress Security (fail-closed default; opt-in via .env for local dev)
    MAX_UPLOAD_SIZE_BYTES: int = 25 * 1024 * 1024  # 25 MiB
    RATE_LIMIT_PER_MINUTE: int = 240
    ALLOW_PRIVATE_EGRESS_URLS: bool = False
    EGRESS_ALLOWED_HOSTS: str = ""

    # Celery execution mode (eager allows sync in-process fallback when broker unavailable in tests)
    CELERY_TASK_ALWAYS_EAGER: bool = False

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def _use_psycopg_driver(cls, value: str | PostgresDsn) -> str:
        database_url = str(value)
        for scheme in ("postgres://", "postgresql://"):
            if database_url.startswith(scheme):
                return database_url.replace(scheme, "postgresql+psycopg://", 1)
        return database_url

    @property
    def allowed_egress_hosts(self) -> set[str]:
        if not self.EGRESS_ALLOWED_HOSTS.strip():
            return set()
        return {h.strip().lower() for h in self.EGRESS_ALLOWED_HOSTS.split(",") if h.strip()}

    @model_validator(mode="after")
    def _validate_production_security(self) -> Self:
        if self.ENVIRONMENT == "production":
            if self.ALLOW_LOCAL_AUTH:
                raise ValueError("ALLOW_LOCAL_AUTH must be False in production")
            if not self.SECRET_KEY or self.SECRET_KEY in {"changethis", "dispatch-local-dev-secret-key-change-in-production"}:
                raise ValueError("SECRET_KEY must be set to a strong value in production")
            if self.ALLOW_PRIVATE_EGRESS_URLS:
                raise ValueError("ALLOW_PRIVATE_EGRESS_URLS must be False in production")
        else:
            if not self.SECRET_KEY or self.SECRET_KEY == "changethis":
                warnings.warn("SECRET_KEY is empty or using a placeholder value; run `make setup`.", stacklevel=1)
        return self


settings = Settings()
