import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    JSON,
    Column,
    DateTime,
    Index,
    Numeric,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


def jsonb_column(default: Any = dict) -> Any:
    return Field(
        default_factory=default,
        sa_column=Column(JSON().with_variant(JSONB, "postgresql"), nullable=False),
    )


def nullable_jsonb_column() -> Any:
    return Field(
        default=None,
        sa_column=Column(JSON().with_variant(JSONB, "postgresql"), nullable=True),
    )


def utc_timestamp_field() -> Any:
    return Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )


def nullable_utc_timestamp_field() -> Any:
    return Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )


def decimal_column(default: Decimal = Decimal("0.0000")) -> Any:
    return Field(
        default=default,
        sa_column=Column(Numeric(18, 4), nullable=False),
    )


# 1. Tenants
class Tenant(SQLModel, table=True):
    __tablename__ = "tenants"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    name: str = Field(max_length=255, nullable=False)
    slug: str = Field(max_length=120, unique=True, index=True, nullable=False)
    is_active: bool = Field(default=True, nullable=False)
    retention_days: int = Field(default=365, nullable=False)
    settings_json: dict[str, Any] = jsonb_column(dict)
    created_at: datetime = utc_timestamp_field()
    updated_at: datetime = utc_timestamp_field()


# 2. Users
class User(SQLModel, table=True):
    __tablename__ = "users"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    email: str = Field(max_length=255, unique=True, index=True, nullable=False)
    full_name: str = Field(max_length=255, default="", nullable=False)
    hashed_password: str | None = Field(default=None, max_length=255)
    entra_oid: str | None = Field(default=None, max_length=128, index=True)
    is_active: bool = Field(default=True, nullable=False)
    is_superuser: bool = Field(default=False, nullable=False)
    created_at: datetime = utc_timestamp_field()
    updated_at: datetime = utc_timestamp_field()


# 3. Memberships (Tenant RBAC)
class Membership(SQLModel, table=True):
    __tablename__ = "memberships"
    __table_args__ = (
        UniqueConstraint("tenant_id", "user_id", name="uq_memberships_tenant_user"),
        Index("ix_memberships_tenant_id", "tenant_id"),
        Index("ix_memberships_user_id", "user_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    user_id: uuid.UUID = Field(foreign_key="users.id", nullable=False)
    role: str = Field(max_length=64, default="operator", nullable=False)
    is_active: bool = Field(default=True, nullable=False)
    created_at: datetime = utc_timestamp_field()


# 4. Document Types
class DocumentType(SQLModel, table=True):
    __tablename__ = "document_types"
    __table_args__ = (
        UniqueConstraint("tenant_id", "slug", name="uq_document_types_tenant_slug"),
        Index("ix_document_types_tenant_id", "tenant_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    name: str = Field(max_length=255, nullable=False)
    slug: str = Field(max_length=120, nullable=False)
    description: str = Field(default="", sa_column=Column(Text, nullable=False))
    # traditional_ml_only | llm_only | hybrid | manual
    classification_strategy: str = Field(max_length=32, default="hybrid", nullable=False)
    confidence_threshold: float = Field(default=0.75, nullable=False)
    classification_examples: list[dict[str, Any]] = jsonb_column(list)
    validation_rules: list[dict[str, Any]] = jsonb_column(list)
    active_schema_id: uuid.UUID | None = Field(default=None)
    is_active: bool = Field(default=True, nullable=False)
    created_at: datetime = utc_timestamp_field()
    updated_at: datetime = utc_timestamp_field()


# 5. Extraction Schemas
class ExtractionSchema(SQLModel, table=True):
    __tablename__ = "extraction_schemas"
    __table_args__ = (
        UniqueConstraint(
            "tenant_id",
            "document_type_id",
            "version",
            name="uq_extraction_schemas_doc_type_version",
        ),
        Index("ix_extraction_schemas_tenant_id", "tenant_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    document_type_id: uuid.UUID = Field(foreign_key="document_types.id", nullable=False)
    name: str = Field(max_length=255, nullable=False)
    version: int = Field(default=1, nullable=False)
    status: str = Field(max_length=32, default="draft", nullable=False)  # draft | published | archived
    fields_definition: list[dict[str, Any]] = jsonb_column(list)
    json_schema: dict[str, Any] = jsonb_column(dict)
    created_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    published_at: datetime | None = nullable_utc_timestamp_field()
    created_at: datetime = utc_timestamp_field()


# 6. Documents
class Document(SQLModel, table=True):
    __tablename__ = "documents"
    __table_args__ = (
        Index("ix_documents_tenant_created", "tenant_id", "created_at"),
        Index("ix_documents_tenant_checksum", "tenant_id", "sha256_checksum"),
        Index("ix_documents_tenant_status", "tenant_id", "status"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    filename: str = Field(max_length=512, nullable=False)
    mime_type: str = Field(max_length=128, nullable=False)
    size_bytes: int = Field(default=0, nullable=False)
    sha256_checksum: str = Field(max_length=64, nullable=False)
    is_duplicate: bool = Field(default=False, nullable=False)
    duplicate_of_id: uuid.UUID | None = Field(default=None)
    source_channel: str = Field(
        max_length=64, default="upload", nullable=False
    )  # upload | api | webhook | power_automate | email | manual_text
    storage_key: str = Field(max_length=1024, nullable=False)
    language: str | None = Field(default=None, max_length=16)
    status: str = Field(
        max_length=32, default="queued", nullable=False
    )  # queued | processing | needs_review | processed | approved | rejected | failed
    document_type_id: uuid.UUID | None = Field(default=None, foreign_key="document_types.id")
    current_version: int = Field(default=1, nullable=False)
    uploaded_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    metadata_json: dict[str, Any] = jsonb_column(dict)
    created_at: datetime = utc_timestamp_field()
    updated_at: datetime = utc_timestamp_field()


# 7. Document Versions
class DocumentVersion(SQLModel, table=True):
    __tablename__ = "document_versions"
    __table_args__ = (
        UniqueConstraint("document_id", "version_number", name="uq_doc_version_num"),
        Index("ix_document_versions_tenant_id", "tenant_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    document_id: uuid.UUID = Field(foreign_key="documents.id", nullable=False)
    version_number: int = Field(default=1, nullable=False)
    extracted_text: str = Field(default="", sa_column=Column(Text, nullable=False))
    layout_json: dict[str, Any] = jsonb_column(dict)
    structured_data: dict[str, Any] = jsonb_column(dict)
    validation_errors: list[dict[str, Any]] = jsonb_column(list)
    is_human_edited: bool = Field(default=False, nullable=False)
    edited_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    created_at: datetime = utc_timestamp_field()


# 8. Processing Jobs
class ProcessingJob(SQLModel, table=True):
    __tablename__ = "processing_jobs"
    __table_args__ = (
        Index("ix_processing_jobs_tenant_doc", "tenant_id", "document_id"),
        Index("ix_processing_jobs_status", "status"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    document_id: uuid.UUID = Field(foreign_key="documents.id", nullable=False)
    correlation_id: str = Field(max_length=128, default="", nullable=False)
    status: str = Field(max_length=32, default="queued", nullable=False)
    current_stage: str = Field(max_length=64, default="ingested", nullable=False)
    provider_mode: str = Field(max_length=32, default="fixture", nullable=False)
    ocr_provider: str = Field(max_length=64, default="", nullable=False)
    llm_model: str = Field(max_length=128, default="", nullable=False)
    prompt_version: str = Field(max_length=64, default="v1", nullable=False)
    tokens_input: int = Field(default=0, nullable=False)
    tokens_output: int = Field(default=0, nullable=False)
    estimated_cost_usd: Decimal = decimal_column(Decimal("0.0000"))
    latency_ms: int = Field(default=0, nullable=False)
    attempt_count: int = Field(default=0, nullable=False)
    error_message: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    checkpoints_json: dict[str, Any] = jsonb_column(dict)
    started_at: datetime | None = nullable_utc_timestamp_field()
    completed_at: datetime | None = nullable_utc_timestamp_field()
    created_at: datetime = utc_timestamp_field()


# 9. Predictions
class Prediction(SQLModel, table=True):
    __tablename__ = "predictions"
    __table_args__ = (
        Index("ix_predictions_tenant_doc", "tenant_id", "document_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    document_id: uuid.UUID = Field(foreign_key="documents.id", nullable=False)
    document_type_id: uuid.UUID | None = Field(default=None, foreign_key="document_types.id")
    predicted_label: str = Field(max_length=128, nullable=False)
    confidence: float = Field(default=0.0, nullable=False)
    probabilities_json: dict[str, float] = jsonb_column(dict)
    classifier_source: str = Field(
        max_length=32, default="hybrid", nullable=False
    )  # traditional_ml | llm | hybrid | manual
    model_version: str = Field(max_length=128, default="v1", nullable=False)
    provider_mode: str = Field(max_length=32, default="fixture", nullable=False)
    is_human_override: bool = Field(default=False, nullable=False)
    created_at: datetime = utc_timestamp_field()


# 10. Extracted Fields
class ExtractedField(SQLModel, table=True):
    __tablename__ = "extracted_fields"
    __table_args__ = (
        Index("ix_extracted_fields_tenant_doc", "tenant_id", "document_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    document_id: uuid.UUID = Field(foreign_key="documents.id", nullable=False)
    document_version: int = Field(default=1, nullable=False)
    field_name: str = Field(max_length=128, nullable=False)
    field_type: str = Field(max_length=32, default="string", nullable=False)
    value_json: Any = nullable_jsonb_column()
    source_evidence: dict[str, Any] = jsonb_column(dict)
    confidence: float | None = Field(default=None)
    # valid | missing_field | invalid_value | conflicting_information | uncertain_extraction
    validation_status: str = Field(max_length=32, default="valid", nullable=False)
    validation_message: str | None = Field(default=None, max_length=512)
    is_human_edited: bool = Field(default=False, nullable=False)
    created_at: datetime = utc_timestamp_field()


# 11. Workflows
class Workflow(SQLModel, table=True):
    __tablename__ = "workflows"
    __table_args__ = (
        Index("ix_workflows_tenant_id", "tenant_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    name: str = Field(max_length=255, nullable=False)
    description: str = Field(default="", sa_column=Column(Text, nullable=False))
    document_type_id: uuid.UUID | None = Field(default=None, foreign_key="document_types.id")
    trigger_event: str = Field(
        max_length=64, default="document.processed", nullable=False
    )
    status: str = Field(max_length=32, default="draft", nullable=False)  # draft | published | archived
    active_version: int | None = Field(default=None)
    draft_definition: dict[str, Any] = jsonb_column(dict)
    retry_policy: dict[str, Any] = jsonb_column(dict)
    created_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    created_at: datetime = utc_timestamp_field()
    updated_at: datetime = utc_timestamp_field()


# 12. Workflow Versions (Immutable published snapshots)
class WorkflowVersion(SQLModel, table=True):
    __tablename__ = "workflow_versions"
    __table_args__ = (
        UniqueConstraint("workflow_id", "version_number", name="uq_workflow_version_num"),
        Index("ix_workflow_versions_tenant_id", "tenant_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    workflow_id: uuid.UUID = Field(foreign_key="workflows.id", nullable=False)
    version_number: int = Field(nullable=False)
    definition_json: dict[str, Any] = jsonb_column(dict)
    published_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    published_at: datetime = utc_timestamp_field()


# 13. Executions
class Execution(SQLModel, table=True):
    __tablename__ = "executions"
    __table_args__ = (
        Index("ix_executions_tenant_status", "tenant_id", "status"),
        Index("ix_executions_tenant_created", "tenant_id", "created_at"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    workflow_id: uuid.UUID = Field(foreign_key="workflows.id", nullable=False)
    workflow_version: int = Field(nullable=False)
    document_id: uuid.UUID | None = Field(default=None, foreign_key="documents.id")
    idempotency_key: str | None = Field(default=None, max_length=128, index=True)
    correlation_id: str = Field(max_length=128, default="", nullable=False)
    # queued | running | awaiting_approval | completed | failed | cancelled | retrying | awaiting_reconciliation
    status: str = Field(max_length=32, default="queued", nullable=False)
    current_node_id: str | None = Field(default=None, max_length=128)
    workflow_snapshot: dict[str, Any] = jsonb_column(dict)
    context_json: dict[str, Any] = jsonb_column(dict)
    error_message: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    retry_count: int = Field(default=0, nullable=False)
    started_at: datetime | None = nullable_utc_timestamp_field()
    completed_at: datetime | None = nullable_utc_timestamp_field()
    created_at: datetime = utc_timestamp_field()
    updated_at: datetime = utc_timestamp_field()


# 14. Execution Steps
class ExecutionStep(SQLModel, table=True):
    __tablename__ = "execution_steps"
    __table_args__ = (
        Index("ix_execution_steps_tenant_exec", "tenant_id", "execution_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    execution_id: uuid.UUID = Field(foreign_key="executions.id", nullable=False)
    node_id: str = Field(max_length=128, nullable=False)
    node_type: str = Field(max_length=64, nullable=False)
    node_label: str = Field(max_length=255, default="", nullable=False)
    status: str = Field(max_length=32, default="pending", nullable=False)
    attempt: int = Field(default=1, nullable=False)
    input_json: dict[str, Any] = jsonb_column(dict)
    output_json: dict[str, Any] = jsonb_column(dict)
    error_message: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    started_at: datetime | None = nullable_utc_timestamp_field()
    completed_at: datetime | None = nullable_utc_timestamp_field()
    created_at: datetime = utc_timestamp_field()


# 15. Approvals
class Approval(SQLModel, table=True):
    __tablename__ = "approvals"
    __table_args__ = (
        Index("ix_approvals_tenant_status", "tenant_id", "status"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    execution_id: uuid.UUID = Field(foreign_key="executions.id", nullable=False)
    document_id: uuid.UUID | None = Field(default=None, foreign_key="documents.id")
    node_id: str = Field(max_length=128, nullable=False)
    title: str = Field(max_length=255, default="Approval required", nullable=False)
    summary: str = Field(default="", sa_column=Column(Text, nullable=False))
    status: str = Field(max_length=32, default="pending", nullable=False)  # pending | approved | rejected
    reviewed_document_version: int = Field(default=1, nullable=False)
    decided_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    comment: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    decided_at: datetime | None = nullable_utc_timestamp_field()
    created_at: datetime = utc_timestamp_field()


# 16. Integrations
class Integration(SQLModel, table=True):
    __tablename__ = "integrations"
    __table_args__ = (
        Index("ix_integrations_tenant_id", "tenant_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    name: str = Field(max_length=255, nullable=False)
    # power_automate | rest_api | webhook | microsoft_teams | microsoft_outlook | sharepoint
    connector_type: str = Field(max_length=64, nullable=False)
    endpoint_url: str = Field(max_length=1024, nullable=False)
    http_method: str = Field(max_length=16, default="POST", nullable=False)
    # none | api_key | bearer | oauth2 | webhook_signature
    auth_type: str = Field(max_length=32, default="none", nullable=False)
    secret_ref: str | None = Field(default=None, max_length=255)
    timeout_seconds: int = Field(default=15, nullable=False)
    supports_idempotency: bool = Field(default=True, nullable=False)
    allowed_operations: list[str] = jsonb_column(list)
    headers_template: dict[str, str] = jsonb_column(dict)
    payload_template: dict[str, Any] = jsonb_column(dict)
    is_active: bool = Field(default=True, nullable=False)
    last_tested_at: datetime | None = nullable_utc_timestamp_field()
    last_test_status: str | None = Field(default=None, max_length=32)
    created_at: datetime = utc_timestamp_field()
    updated_at: datetime = utc_timestamp_field()


# 17. Datasets
class Dataset(SQLModel, table=True):
    __tablename__ = "datasets"
    __table_args__ = (
        Index("ix_datasets_tenant_id", "tenant_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    name: str = Field(max_length=255, nullable=False)
    description: str = Field(default="", sa_column=Column(Text, nullable=False))
    dataset_type: str = Field(
        max_length=32, default="evaluation", nullable=False
    )  # training | validation | test | evaluation
    document_type_id: uuid.UUID | None = Field(default=None, foreign_key="document_types.id")
    samples_json: list[dict[str, Any]] = jsonb_column(list)
    sample_count: int = Field(default=0, nullable=False)
    leakage_checked: bool = Field(default=True, nullable=False)
    leakage_warnings: list[str] = jsonb_column(list)
    created_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    created_at: datetime = utc_timestamp_field()


# 18. Evaluation Runs
class EvaluationRun(SQLModel, table=True):
    __tablename__ = "evaluation_runs"
    __table_args__ = (
        Index("ix_evaluation_runs_tenant_id", "tenant_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    dataset_id: uuid.UUID = Field(foreign_key="datasets.id", nullable=False)
    model_version_id: uuid.UUID | None = Field(default=None, foreign_key="model_versions.id")
    name: str = Field(max_length=255, nullable=False)
    evaluation_type: str = Field(
        max_length=32, default="classification", nullable=False
    )  # classification | extraction | end_to_end
    status: str = Field(max_length=32, default="queued", nullable=False)
    prompt_version: str = Field(max_length=64, default="v1", nullable=False)
    provider_mode: str = Field(max_length=32, default="fixture", nullable=False)
    mlflow_run_id: str | None = Field(default=None, max_length=128)
    metrics_json: dict[str, Any] = jsonb_column(dict)
    item_results_json: list[dict[str, Any]] = jsonb_column(list)
    estimated_cost_usd: Decimal = decimal_column(Decimal("0.0000"))
    created_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    completed_at: datetime | None = nullable_utc_timestamp_field()
    created_at: datetime = utc_timestamp_field()


# 19. Model Versions
class ModelVersion(SQLModel, table=True):
    __tablename__ = "model_versions"
    __table_args__ = (
        Index("ix_model_versions_tenant_id", "tenant_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    name: str = Field(max_length=255, nullable=False)
    version: str = Field(max_length=64, nullable=False)
    model_type: str = Field(
        max_length=32, default="traditional_ml", nullable=False
    )  # traditional_ml | llm_prompt | hybrid
    algorithm: str = Field(max_length=64, default="tfidf_logreg", nullable=False)
    stage: str = Field(
        max_length=32, default="staging", nullable=False
    )  # staging | production | archived
    artifact_uri: str = Field(max_length=1024, default="", nullable=False)
    mlflow_run_id: str | None = Field(default=None, max_length=128)
    metrics_json: dict[str, Any] = jsonb_column(dict)
    quality_gate_passed: bool = Field(default=False, nullable=False)
    promoted_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    promoted_at: datetime | None = nullable_utc_timestamp_field()
    created_at: datetime = utc_timestamp_field()


# 20. Audit Events (Append-only)
class AuditEvent(SQLModel, table=True):
    __tablename__ = "audit_events"
    __table_args__ = (
        Index("ix_audit_events_tenant_created", "tenant_id", "created_at"),
        Index("ix_audit_events_correlation", "correlation_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    actor_user_id: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    actor_email: str = Field(max_length=255, default="system", nullable=False)
    action: str = Field(max_length=128, nullable=False)
    resource_type: str = Field(max_length=64, nullable=False)
    resource_id: str = Field(max_length=128, default="", nullable=False)
    correlation_id: str = Field(max_length=128, default="", nullable=False)
    details_json: dict[str, Any] = jsonb_column(dict)
    created_at: datetime = utc_timestamp_field()


# 21. Outbox Events (Transactional Outbox)
class OutboxEvent(SQLModel, table=True):
    __tablename__ = "outbox_events"
    __table_args__ = (
        Index("ix_outbox_events_unpublished", "published_at", "created_at"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    aggregate_type: str = Field(max_length=64, nullable=False)
    aggregate_id: str = Field(max_length=128, nullable=False)
    event_type: str = Field(max_length=128, nullable=False)
    payload_json: dict[str, Any] = jsonb_column(dict)
    published_at: datetime | None = nullable_utc_timestamp_field()
    retry_count: int = Field(default=0, nullable=False)
    last_error: str | None = Field(default=None, sa_column=Column(Text, nullable=True))
    created_at: datetime = utc_timestamp_field()


# 22. Idempotency Keys
class IdempotencyKey(SQLModel, table=True):
    __tablename__ = "idempotency_keys"
    __table_args__ = (
        UniqueConstraint("tenant_id", "key", name="uq_idempotency_tenant_key"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: uuid.UUID = Field(foreign_key="tenants.id", nullable=False)
    key: str = Field(max_length=128, nullable=False)
    request_hash: str = Field(max_length=64, nullable=False)
    response_status: int = Field(default=200, nullable=False)
    response_body: dict[str, Any] = jsonb_column(dict)
    created_at: datetime = utc_timestamp_field()
