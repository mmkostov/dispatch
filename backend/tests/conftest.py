import os
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

os.environ["ENVIRONMENT"] = "test"
os.environ["CELERY_TASK_ALWAYS_EAGER"] = "true"
os.environ["DISPATCH_PROVIDER_MODE"] = "fixture"
os.environ["ALLOW_LOCAL_AUTH"] = "true"
os.environ["SECRET_KEY"] = "test-suite-ephemeral-signing-key"
os.environ["FIRST_SUPERUSER_PASSWORD"] = "TestSuiteAdminPass!2026"

import app.db.models  # noqa: F401
from app.core.config import settings
from app.core.database import get_session
from app.core.seed import seed_initial_data
from app.main import app


@pytest.fixture(name="session")
def session_fixture(tmp_path: Path) -> Generator[Session, None, None]:
    settings.ENVIRONMENT = "test"
    settings.CELERY_TASK_ALWAYS_EAGER = True
    settings.LOCAL_STORAGE_PATH = str(tmp_path / "storage")
    settings.ML_MODELS_PATH = str(tmp_path / "models")

    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(test_engine)
    with Session(test_engine) as session:
        seed_initial_data(session)
        yield session


@pytest.fixture(name="client")
def client_fixture(session: Session) -> Generator[TestClient, None, None]:
    def get_session_override() -> Generator[Session, None, None]:
        yield session

    app.dependency_overrides[get_session] = get_session_override
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()


@pytest.fixture(name="admin_headers")
def admin_headers_fixture(client: TestClient) -> dict[str, str]:
    resp = client.post(
        "/api/v1/auth/login",
        data={
            "username": str(settings.FIRST_SUPERUSER),
            "password": settings.FIRST_SUPERUSER_PASSWORD,
        },
    )
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
