import re
import uuid
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlmodel import col, select

from app.core.deps import ActiveTenantContext, SessionDep, require_permission
from app.core.rbac import Permission
from app.db.models import DocumentType, ExtractionSchema, utcnow
from app.modules.audit.router import record_audit_event

FieldTypeLiteral = Literal[
    "string",
    "integer",
    "decimal",
    "boolean",
    "date",
    "currency",
    "enum",
    "array",
    "object",
]


class SchemaFieldDefinition(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    type: FieldTypeLiteral = "string"
    required: bool = False
    description: str = ""
    enum_values: list[str] = Field(default_factory=list)
    item_type: str | None = None
    properties: list["SchemaFieldDefinition"] = Field(default_factory=list)


def compile_fields_to_json_schema(
    fields: list[dict[str, Any]], title: str = "ExtractionSchema"
) -> dict[str, Any]:
    """Compile visual extraction field definitions into a standard JSON Schema (Draft 2020-12)."""
    properties: dict[str, Any] = {}
    required: list[str] = []

    for f in fields:
        name = str(f.get("name", "")).strip()
        if not name:
            continue
        ftype = str(f.get("type", "string"))
        desc_text = str(f.get("description", ""))
        prop: dict[str, Any]

        if ftype == "integer":
            prop = {"type": ["integer", "null"]}
        elif ftype in {"decimal", "currency"}:
            prop = {"type": ["number", "null"]}
        elif ftype == "boolean":
            prop = {"type": ["boolean", "null"]}
        elif ftype == "date":
            prop = {"type": ["string", "null"], "format": "date"}
        elif ftype == "enum":
            enum_vals = list(f.get("enum_values") or [])
            prop = {"type": ["string", "null"]}
            if enum_vals:
                prop["enum"] = enum_vals + [None]
        elif ftype == "array":
            item_type = f.get("item_type") or "string"
            prop = {"type": ["array", "null"], "items": {"type": item_type}}
        elif ftype == "object":
            nested_fields = f.get("properties") or []
            if nested_fields:
                nested = compile_fields_to_json_schema(nested_fields, title=name)
                prop = {
                    "type": ["object", "null"],
                    "properties": nested["properties"],
                }
            else:
                prop = {"type": ["object", "null"]}
        else:
            prop = {"type": ["string", "null"]}

        if desc_text:
            prop["description"] = desc_text
        properties[name] = prop
        if f.get("required"):
            required.append(name)

    return {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": title,
        "type": "object",
        "properties": properties,
        "required": required,
        "additionalProperties": False,
    }


class DocumentTypeCreate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    slug: str | None = Field(default=None, max_length=120)
    description: str = ""
    classification_strategy: Literal[
        "traditional_ml_only", "llm_only", "hybrid", "manual"
    ] = "hybrid"
    confidence_threshold: float = Field(default=0.75, ge=0.0, le=1.0)
    classification_examples: list[dict[str, Any]] = Field(default_factory=list)
    validation_rules: list[dict[str, Any]] = Field(default_factory=list)


class DocumentTypeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = None
    classification_strategy: Literal[
        "traditional_ml_only", "llm_only", "hybrid", "manual"
    ] | None = None
    confidence_threshold: float | None = Field(default=None, ge=0.0, le=1.0)
    classification_examples: list[dict[str, Any]] | None = None
    validation_rules: list[dict[str, Any]] | None = None
    is_active: bool | None = None


class DocumentTypeResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    slug: str
    description: str
    classification_strategy: str
    confidence_threshold: float
    classification_examples: list[dict[str, Any]]
    validation_rules: list[dict[str, Any]]
    active_schema_id: uuid.UUID | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class ExtractionSchemaCreate(BaseModel):
    document_type_id: uuid.UUID
    name: str = Field(min_length=2, max_length=255)
    fields_definition: list[SchemaFieldDefinition] = Field(min_length=1)
    publish: bool = False


class ExtractionSchemaResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    document_type_id: uuid.UUID
    name: str
    version: int
    status: str
    fields_definition: list[dict[str, Any]]
    json_schema: dict[str, Any]
    published_at: datetime | None
    created_at: datetime


doc_types_router = APIRouter(prefix="/document-types", tags=["document-types"])
schemas_router = APIRouter(prefix="/schemas", tags=["schemas"])


@doc_types_router.get(
    "",
    response_model=list[DocumentTypeResponse],
    dependencies=[require_permission(Permission.DOCUMENT_TYPES_READ)],
)
def list_document_types(
    session: SessionDep, ctx: ActiveTenantContext
) -> list[DocumentTypeResponse]:
    rows = session.exec(
        select(DocumentType)
        .where(DocumentType.tenant_id == ctx.tenant.id)
        .order_by(DocumentType.name)
    ).all()
    return [DocumentTypeResponse.model_validate(r, from_attributes=True) for r in rows]


@doc_types_router.post(
    "",
    response_model=DocumentTypeResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[require_permission(Permission.DOCUMENT_TYPES_WRITE)],
)
def create_document_type(
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: DocumentTypeCreate,
) -> DocumentTypeResponse:
    slug = (
        re.sub(r"[^a-z0-9]+", "-", (payload.slug or payload.name).lower()).strip("-")
        or f"type-{str(uuid.uuid4())[:6]}"
    )
    existing = session.exec(
        select(DocumentType).where(
            DocumentType.tenant_id == ctx.tenant.id,
            DocumentType.slug == slug,
        )
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Document type with slug '{slug}' already exists",
        )

    dt = DocumentType(
        tenant_id=ctx.tenant.id,
        name=payload.name.strip(),
        slug=slug,
        description=payload.description,
        classification_strategy=payload.classification_strategy,
        confidence_threshold=payload.confidence_threshold,
        classification_examples=payload.classification_examples,
        validation_rules=payload.validation_rules,
    )
    session.add(dt)
    session.flush()
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="document_type.created",
        resource_type="document_type",
        resource_id=str(dt.id),
        correlation_id=ctx.correlation_id,
        details={"name": dt.name, "slug": dt.slug},
    )
    session.commit()
    session.refresh(dt)
    return DocumentTypeResponse.model_validate(dt, from_attributes=True)


@doc_types_router.patch(
    "/{document_type_id}",
    response_model=DocumentTypeResponse,
    dependencies=[require_permission(Permission.DOCUMENT_TYPES_WRITE)],
)
def update_document_type(
    document_type_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: DocumentTypeUpdate,
) -> DocumentTypeResponse:
    dt = session.exec(
        select(DocumentType).where(
            DocumentType.id == document_type_id,
            DocumentType.tenant_id == ctx.tenant.id,
        )
    ).first()
    if not dt:
        raise HTTPException(status_code=404, detail="Document type not found")

    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(dt, k, v)
    dt.updated_at = utcnow()
    session.add(dt)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="document_type.updated",
        resource_type="document_type",
        resource_id=str(dt.id),
        correlation_id=ctx.correlation_id,
        details=payload.model_dump(exclude_none=True),
    )
    session.commit()
    session.refresh(dt)
    return DocumentTypeResponse.model_validate(dt, from_attributes=True)


@doc_types_router.delete(
    "/{document_type_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[require_permission(Permission.DOCUMENT_TYPES_WRITE)],
)
def delete_document_type(
    document_type_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
) -> None:
    dt = session.exec(
        select(DocumentType).where(
            DocumentType.id == document_type_id,
            DocumentType.tenant_id == ctx.tenant.id,
        )
    ).first()
    if not dt:
        raise HTTPException(status_code=404, detail="Document type not found")
    dt.is_active = False
    dt.updated_at = utcnow()
    session.add(dt)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="document_type.archived",
        resource_type="document_type",
        resource_id=str(dt.id),
        correlation_id=ctx.correlation_id,
    )
    session.commit()


@schemas_router.get(
    "",
    response_model=list[ExtractionSchemaResponse],
    dependencies=[require_permission(Permission.DOCUMENT_TYPES_READ)],
)
def list_schemas(
    session: SessionDep,
    ctx: ActiveTenantContext,
    document_type_id: uuid.UUID | None = Query(default=None),
) -> list[ExtractionSchemaResponse]:
    stmt = select(ExtractionSchema).where(ExtractionSchema.tenant_id == ctx.tenant.id)
    if document_type_id:
        stmt = stmt.where(ExtractionSchema.document_type_id == document_type_id)
    rows = session.exec(stmt.order_by(desc(col(ExtractionSchema.created_at)))).all()
    return [ExtractionSchemaResponse.model_validate(r, from_attributes=True) for r in rows]


@schemas_router.post(
    "",
    response_model=ExtractionSchemaResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[require_permission(Permission.DOCUMENT_TYPES_WRITE)],
)
def create_schema(
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: ExtractionSchemaCreate,
) -> ExtractionSchemaResponse:
    dt = session.exec(
        select(DocumentType).where(
            DocumentType.id == payload.document_type_id,
            DocumentType.tenant_id == ctx.tenant.id,
        )
    ).first()
    if not dt:
        raise HTTPException(status_code=404, detail="Document type not found")

    latest = session.exec(
        select(ExtractionSchema)
        .where(
            ExtractionSchema.tenant_id == ctx.tenant.id,
            ExtractionSchema.document_type_id == dt.id,
        )
        .order_by(desc(col(ExtractionSchema.version)))
    ).first()
    next_version = (latest.version + 1) if latest else 1

    fields_dicts = [f.model_dump() for f in payload.fields_definition]
    json_schema = compile_fields_to_json_schema(fields_dicts, title=payload.name)

    schema_row = ExtractionSchema(
        tenant_id=ctx.tenant.id,
        document_type_id=dt.id,
        name=payload.name.strip(),
        version=next_version,
        status="published" if payload.publish else "draft",
        fields_definition=fields_dicts,
        json_schema=json_schema,
        created_by=ctx.user.id,
        published_at=utcnow() if payload.publish else None,
    )
    session.add(schema_row)
    session.flush()

    if payload.publish:
        dt.active_schema_id = schema_row.id
        dt.updated_at = utcnow()
        session.add(dt)

    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="extraction_schema.created",
        resource_type="extraction_schema",
        resource_id=str(schema_row.id),
        correlation_id=ctx.correlation_id,
        details={"version": next_version, "status": schema_row.status},
    )
    session.commit()
    session.refresh(schema_row)
    return ExtractionSchemaResponse.model_validate(schema_row, from_attributes=True)


@schemas_router.post(
    "/{schema_id}/publish",
    response_model=ExtractionSchemaResponse,
    dependencies=[require_permission(Permission.DOCUMENT_TYPES_WRITE)],
)
def publish_schema(
    schema_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
) -> ExtractionSchemaResponse:
    schema_row = session.exec(
        select(ExtractionSchema).where(
            ExtractionSchema.id == schema_id,
            ExtractionSchema.tenant_id == ctx.tenant.id,
        )
    ).first()
    if not schema_row:
        raise HTTPException(status_code=404, detail="Extraction schema not found")

    schema_row.status = "published"
    schema_row.published_at = utcnow()
    session.add(schema_row)

    dt = session.get(DocumentType, schema_row.document_type_id)
    if dt and dt.tenant_id == ctx.tenant.id:
        dt.active_schema_id = schema_row.id
        dt.updated_at = utcnow()
        session.add(dt)

    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="extraction_schema.published",
        resource_type="extraction_schema",
        resource_id=str(schema_row.id),
        correlation_id=ctx.correlation_id,
        details={"version": schema_row.version},
    )
    session.commit()
    session.refresh(schema_row)
    return ExtractionSchemaResponse.model_validate(schema_row, from_attributes=True)
