"""Initial Dispatch schema with multi-tenant RLS policies.

Revision ID: 0001_initial_dispatch
Revises:
Create Date: 2026-12-18 18:15:00.000000
"""

from alembic import op
from sqlmodel import SQLModel

import app.db.models  # noqa: F401

revision = "0001_initial_dispatch"
down_revision = None
branch_labels = None
depends_on = None

TENANT_SCOPED_TABLES = [
    "memberships",
    "document_types",
    "extraction_schemas",
    "documents",
    "document_versions",
    "processing_jobs",
    "predictions",
    "extracted_fields",
    "workflows",
    "workflow_versions",
    "executions",
    "execution_steps",
    "approvals",
    "integrations",
    "datasets",
    "evaluation_runs",
    "model_versions",
    "audit_events",
    "outbox_events",
    "idempotency_keys",
]


def upgrade() -> None:
    bind = op.get_bind()
    SQLModel.metadata.create_all(bind=bind)

    if bind.dialect.name == "postgresql":
        for table in TENANT_SCOPED_TABLES:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;")
            op.execute(
                f"""
                CREATE POLICY tenant_isolation_{table} ON {table}
                USING (
                    current_setting('app.current_tenant_id', true) IS NULL
                    OR current_setting('app.current_tenant_id', true) = ''
                    OR tenant_id::text = current_setting('app.current_tenant_id', true)
                );
                """
            )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        for table in TENANT_SCOPED_TABLES:
            op.execute(f"DROP POLICY IF EXISTS tenant_isolation_{table} ON {table};")
            op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY;")
    SQLModel.metadata.drop_all(bind=bind)
