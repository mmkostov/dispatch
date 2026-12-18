import uuid
from collections.abc import Generator

from sqlalchemy import text
from sqlmodel import Session, create_engine

from app.core.config import settings

engine = create_engine(
    str(settings.DATABASE_URL),
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
)


def get_session() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session


def set_tenant_rls_context(session: Session, tenant_id: uuid.UUID) -> None:
    """Set PostgreSQL session-local tenant context for Row-Level Security policies."""
    if session.bind and session.bind.dialect.name == "postgresql":
        session.execute(
            text("SELECT set_config('app.current_tenant_id', :tenant_id, true)"),
            {"tenant_id": str(tenant_id)},
        )
