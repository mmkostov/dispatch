import hashlib
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from fastapi import (
    APIRouter,
    File,
    Header,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from pydantic import BaseModel, Field
from sqlalchemy import desc, func
from sqlmodel import col, select

from app.core.config import settings
from app.core.deps import ActiveTenantContext, SessionDep, require_permission
from app.core.rbac import Permission
from app.db.models import (
    Document,
    DocumentType,
    DocumentVersion,
    Execution,
    ExtractedField,
    OutboxEvent,
    Prediction,
    ProcessingJob,
    utcnow,
)
from app.infrastructure.providers.storage import get_storage_provider
from app.modules.audit.router import record_audit_event
from app.modules.documents.pipeline import process_document_pipeline

router = APIRouter(prefix="/documents", tags=["documents"])

ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/csv",
    "application/json",
}

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".docx", ".txt", ".csv", ".json"}

# Known malicious markers (EICAR test signature, embedded script tags in plain uploads)
MALICIOUS_SIGNATURES = (
    b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
    b"<script",
    b"javascript:",
)


def _validate_and_scan_file(filename: str, mime_type: str, content: bytes) -> str:
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(content) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_BYTES // (1024 * 1024)} MiB",
        )

    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ALLOWED_EXTENSIONS and mime_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported file format '{filename}' ({mime_type})",
        )

    # Magic-byte verification for binary formats
    if ext == ".pdf" and not content.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="File signature does not match PDF format")
    if ext == ".png" and not content.startswith(b"\x89PNG\r\n\x1a\n"):
        raise HTTPException(status_code=400, detail="File signature does not match PNG format")
    if ext in {".jpg", ".jpeg"} and not content.startswith(b"\xff\xd8\xff"):
        raise HTTPException(status_code=400, detail="File signature does not match JPEG format")
    if ext == ".docx" and not content.startswith(b"PK\x03\x04"):
        raise HTTPException(status_code=400, detail="File signature does not match DOCX archive")

    lowered_head = content[:65536].lower()
    for sig in MALICIOUS_SIGNATURES:
        if sig.lower() in lowered_head:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file was rejected by security content scan",
            )

    if mime_type in ALLOWED_MIME_TYPES:
        return mime_type
    ext_map = {
        ".pdf": "application/pdf",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".txt": "text/plain",
        ".csv": "text/csv",
        ".json": "application/json",
    }
    return ext_map.get(ext, "text/plain")


class DocumentIngestAck(BaseModel):
    document_id: uuid.UUID
    processing_job_id: uuid.UUID
    status: str
    is_duplicate: bool
    duplicate_of_id: uuid.UUID | None
    sha256_checksum: str


class ManualTextIngestRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    content: str = Field(min_length=1, max_length=200000)
    source_channel: str = "manual_text"
    metadata: dict[str, Any] = Field(default_factory=dict)


class DocumentSummaryResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    filename: str
    mime_type: str
    size_bytes: int
    sha256_checksum: str
    is_duplicate: bool
    source_channel: str
    language: str | None
    status: str
    document_type_id: uuid.UUID | None
    current_version: int
    created_at: datetime
    updated_at: datetime


class DocumentListResponse(BaseModel):
    items: list[DocumentSummaryResponse]
    total: int
    limit: int
    offset: int


class ExtractedFieldResponse(BaseModel):
    id: uuid.UUID
    field_name: str
    field_type: str
    value_json: Any
    source_evidence: dict[str, Any]
    validation_status: str
    validation_message: str | None
    is_human_edited: bool


class PredictionResponse(BaseModel):
    id: uuid.UUID
    predicted_label: str
    confidence: float
    probabilities_json: dict[str, float]
    classifier_source: str
    model_version: str
    provider_mode: str
    is_human_override: bool
    created_at: datetime


class ProcessingJobResponse(BaseModel):
    id: uuid.UUID
    status: str
    current_stage: str
    provider_mode: str
    ocr_provider: str
    llm_model: str
    prompt_version: str
    tokens_input: int
    tokens_output: int
    estimated_cost_usd: Decimal
    latency_ms: int
    error_message: str | None
    created_at: datetime
    completed_at: datetime | None


class DocumentDetailResponse(DocumentSummaryResponse):
    extracted_text: str
    structured_data: dict[str, Any]
    validation_errors: list[dict[str, Any]]
    fields: list[ExtractedFieldResponse]
    predictions: list[PredictionResponse]
    processing_jobs: list[ProcessingJobResponse]
    executions: list[dict[str, Any]]


class FieldCorrectionRequest(BaseModel):
    fields: dict[str, Any]


class ClassificationOverrideRequest(BaseModel):
    document_type_id: uuid.UUID


def _dispatch_processing_job(
    session: SessionDep,
    *,
    tenant_id: uuid.UUID,
    document_id: uuid.UUID,
    job_id: uuid.UUID,
) -> None:
    """Dispatch to Celery asynchronously, falling back to in-process execution only in eager/test mode or when broker is offline."""
    if settings.CELERY_TASK_ALWAYS_EAGER or settings.ENVIRONMENT == "test":
        process_document_pipeline(
            session, tenant_id=tenant_id, document_id=document_id, job_id=job_id
        )
        return
    try:
        from app.workers.tasks import process_document_task

        process_document_task.delay(str(tenant_id), str(document_id), str(job_id))
    except Exception:
        # Resilient fallback for single-process local dev without running Redis/Celery
        process_document_pipeline(
            session, tenant_id=tenant_id, document_id=document_id, job_id=job_id
        )


def _ingest_bytes(
    session: SessionDep,
    ctx: ActiveTenantContext,
    *,
    filename: str,
    mime_type: str,
    content: bytes,
    source_channel: str,
    metadata: dict[str, Any] | None = None,
) -> DocumentIngestAck:
    validated_mime = _validate_and_scan_file(filename, mime_type, content)
    checksum = hashlib.sha256(content).hexdigest()

    existing = session.exec(
        select(Document).where(
            Document.tenant_id == ctx.tenant.id,
            Document.sha256_checksum == checksum,
        )
    ).first()

    doc_id = uuid.uuid4()
    storage_key = f"{ctx.tenant.id}/{doc_id}/{filename}"
    get_storage_provider().put_bytes(storage_key, content, content_type=validated_mime)

    doc = Document(
        id=doc_id,
        tenant_id=ctx.tenant.id,
        filename=filename,
        mime_type=validated_mime,
        size_bytes=len(content),
        sha256_checksum=checksum,
        is_duplicate=existing is not None,
        duplicate_of_id=existing.id if existing else None,
        source_channel=source_channel,
        storage_key=storage_key,
        status="queued",
        uploaded_by=ctx.user.id,
        metadata_json=metadata or {},
    )
    job = ProcessingJob(
        tenant_id=ctx.tenant.id,
        document_id=doc.id,
        correlation_id=ctx.correlation_id,
        status="queued",
        provider_mode=settings.DISPATCH_PROVIDER_MODE,
    )
    outbox = OutboxEvent(
        tenant_id=ctx.tenant.id,
        aggregate_type="document",
        aggregate_id=str(doc.id),
        event_type="document.ingested",
        payload_json={"document_id": str(doc.id), "job_id": str(job.id)},
    )
    session.add(doc)
    session.add(job)
    session.add(outbox)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="document.ingested",
        resource_type="document",
        resource_id=str(doc.id),
        correlation_id=ctx.correlation_id,
        details={
            "filename": filename,
            "source_channel": source_channel,
            "is_duplicate": doc.is_duplicate,
        },
    )
    session.commit()

    _dispatch_processing_job(
        session, tenant_id=ctx.tenant.id, document_id=doc.id, job_id=job.id
    )

    return DocumentIngestAck(
        document_id=doc.id,
        processing_job_id=job.id,
        status="accepted",
        is_duplicate=doc.is_duplicate,
        duplicate_of_id=doc.duplicate_of_id,
        sha256_checksum=checksum,
    )


@router.post(
    "",
    response_model=DocumentIngestAck,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[require_permission(Permission.DOCUMENTS_WRITE)],
)
async def upload_document(
    session: SessionDep,
    ctx: ActiveTenantContext,
    file: UploadFile = File(...),
    source_channel: str = Query(default="upload"),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> DocumentIngestAck:
    content = await file.read()
    return _ingest_bytes(
        session,
        ctx,
        filename=file.filename or "document.txt",
        mime_type=file.content_type or "application/octet-stream",
        content=content,
        source_channel=source_channel,
        metadata={"idempotency_key": idempotency_key} if idempotency_key else {},
    )


@router.post(
    "/text",
    response_model=DocumentIngestAck,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[require_permission(Permission.DOCUMENTS_WRITE)],
)
def ingest_manual_text(
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: ManualTextIngestRequest,
) -> DocumentIngestAck:
    filename = payload.title if payload.title.endswith(".txt") else f"{payload.title}.txt"
    return _ingest_bytes(
        session,
        ctx,
        filename=filename,
        mime_type="text/plain",
        content=payload.content.encode("utf-8"),
        source_channel=payload.source_channel,
        metadata=payload.metadata,
    )


@router.post(
    "/webhook",
    response_model=DocumentIngestAck,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[require_permission(Permission.DOCUMENTS_WRITE)],
)
def ingest_webhook_event(
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: ManualTextIngestRequest,
) -> DocumentIngestAck:
    """Ingest structured or unstructured events from external webhooks, email pipelines, or Power Automate."""
    filename = payload.title if payload.title.endswith(".txt") else f"{payload.title}.txt"
    channel = payload.source_channel if payload.source_channel in {"webhook", "power_automate", "email"} else "webhook"
    return _ingest_bytes(
        session,
        ctx,
        filename=filename,
        mime_type="text/plain",
        content=payload.content.encode("utf-8"),
        source_channel=channel,
        metadata=payload.metadata,
    )


@router.get(
    "",
    response_model=DocumentListResponse,
    dependencies=[require_permission(Permission.DOCUMENTS_READ)],
)
def list_documents(
    session: SessionDep,
    ctx: ActiveTenantContext,
    status_filter: str | None = Query(default=None, alias="status"),
    document_type_id: uuid.UUID | None = None,
    search: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> DocumentListResponse:
    stmt = select(Document).where(Document.tenant_id == ctx.tenant.id)
    count_stmt = select(func.count()).select_from(Document).where(
        Document.tenant_id == ctx.tenant.id
    )
    if status_filter:
        stmt = stmt.where(Document.status == status_filter)
        count_stmt = count_stmt.where(Document.status == status_filter)
    if document_type_id:
        stmt = stmt.where(Document.document_type_id == document_type_id)
        count_stmt = count_stmt.where(Document.document_type_id == document_type_id)
    if search:
        stmt = stmt.where(Document.filename.ilike(f"%{search}%"))  # type: ignore[attr-defined]
        count_stmt = count_stmt.where(Document.filename.ilike(f"%{search}%"))  # type: ignore[attr-defined]

    total = int(session.exec(count_stmt).one())
    rows = session.exec(
        stmt.order_by(desc(col(Document.created_at))).offset(offset).limit(limit)
    ).all()
    return DocumentListResponse(
        items=[DocumentSummaryResponse.model_validate(r, from_attributes=True) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{document_id}",
    response_model=DocumentDetailResponse,
    dependencies=[require_permission(Permission.DOCUMENTS_READ)],
)
def get_document_detail(
    document_id: uuid.UUID, session: SessionDep, ctx: ActiveTenantContext
) -> DocumentDetailResponse:
    doc = session.exec(
        select(Document).where(
            Document.id == document_id, Document.tenant_id == ctx.tenant.id
        )
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    version = session.exec(
        select(DocumentVersion)
        .where(
            DocumentVersion.document_id == doc.id,
            DocumentVersion.tenant_id == ctx.tenant.id,
        )
        .order_by(desc(col(DocumentVersion.version_number)))
    ).first()

    fields = session.exec(
        select(ExtractedField).where(
            ExtractedField.document_id == doc.id,
            ExtractedField.tenant_id == ctx.tenant.id,
            ExtractedField.document_version == doc.current_version,
        )
    ).all()

    predictions = session.exec(
        select(Prediction)
        .where(
            Prediction.document_id == doc.id,
            Prediction.tenant_id == ctx.tenant.id,
        )
        .order_by(desc(col(Prediction.created_at)))
    ).all()

    jobs = session.exec(
        select(ProcessingJob)
        .where(
            ProcessingJob.document_id == doc.id,
            ProcessingJob.tenant_id == ctx.tenant.id,
        )
        .order_by(desc(col(ProcessingJob.created_at)))
    ).all()

    execs = session.exec(
        select(Execution)
        .where(
            Execution.document_id == doc.id,
            Execution.tenant_id == ctx.tenant.id,
        )
        .order_by(desc(col(Execution.created_at)))
    ).all()

    base = DocumentSummaryResponse.model_validate(doc, from_attributes=True)
    return DocumentDetailResponse(
        **base.model_dump(),
        extracted_text=version.extracted_text if version else "",
        structured_data=version.structured_data if version else {},
        validation_errors=version.validation_errors if version else [],
        fields=[ExtractedFieldResponse.model_validate(f, from_attributes=True) for f in fields],
        predictions=[PredictionResponse.model_validate(p, from_attributes=True) for p in predictions],
        processing_jobs=[ProcessingJobResponse.model_validate(j, from_attributes=True) for j in jobs],
        executions=[
            {
                "id": str(e.id),
                "workflow_id": str(e.workflow_id),
                "workflow_version": e.workflow_version,
                "status": e.status,
                "created_at": e.created_at.isoformat(),
            }
            for e in execs
        ],
    )


@router.get(
    "/{document_id}/content",
    dependencies=[require_permission(Permission.DOCUMENTS_READ)],
)
def download_document_content(
    document_id: uuid.UUID, session: SessionDep, ctx: ActiveTenantContext
) -> Response:
    doc = session.exec(
        select(Document).where(
            Document.id == document_id, Document.tenant_id == ctx.tenant.id
        )
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    data = get_storage_provider().get_bytes(doc.storage_key)
    return Response(
        content=data,
        media_type=doc.mime_type,
        headers={"Content-Disposition": f'inline; filename="{doc.filename}"'},
    )


@router.patch(
    "/{document_id}/fields",
    response_model=DocumentDetailResponse,
    dependencies=[require_permission(Permission.DOCUMENTS_REVIEW)],
)
def update_document_fields(
    document_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: FieldCorrectionRequest,
) -> DocumentDetailResponse:
    doc = session.exec(
        select(Document).where(
            Document.id == document_id, Document.tenant_id == ctx.tenant.id
        )
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    latest_ver = session.exec(
        select(DocumentVersion)
        .where(
            DocumentVersion.document_id == doc.id,
            DocumentVersion.tenant_id == ctx.tenant.id,
        )
        .order_by(desc(col(DocumentVersion.version_number)))
    ).first()

    new_ver_num = doc.current_version + 1
    merged_data = {**(latest_ver.structured_data if latest_ver else {}), **payload.fields}
    new_ver = DocumentVersion(
        tenant_id=ctx.tenant.id,
        document_id=doc.id,
        version_number=new_ver_num,
        extracted_text=latest_ver.extracted_text if latest_ver else "",
        layout_json=latest_ver.layout_json if latest_ver else {},
        structured_data=merged_data,
        validation_errors=[],
        is_human_edited=True,
        edited_by=ctx.user.id,
    )
    session.add(new_ver)

    prev_fields = session.exec(
        select(ExtractedField).where(
            ExtractedField.document_id == doc.id,
            ExtractedField.tenant_id == ctx.tenant.id,
            ExtractedField.document_version == doc.current_version,
        )
    ).all()
    prev_map = {f.field_name: f for f in prev_fields}

    for fname, val in merged_data.items():
        pf = prev_map.get(fname)
        edited = fname in payload.fields
        session.add(
            ExtractedField(
                tenant_id=ctx.tenant.id,
                document_id=doc.id,
                document_version=new_ver_num,
                field_name=fname,
                field_type=pf.field_type if pf else "string",
                value_json=val,
                source_evidence=pf.source_evidence if pf else {},
                validation_status="valid",
                is_human_edited=edited or (pf.is_human_edited if pf else False),
            )
        )

    doc.current_version = new_ver_num
    doc.status = "processed"
    doc.updated_at = utcnow()
    session.add(doc)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="document.fields_corrected",
        resource_type="document",
        resource_id=str(doc.id),
        correlation_id=ctx.correlation_id,
        details={"new_version": new_ver_num, "edited_fields": list(payload.fields.keys())},
    )
    session.commit()
    return get_document_detail(document_id, session, ctx)


@router.patch(
    "/{document_id}/classification",
    response_model=DocumentDetailResponse,
    dependencies=[require_permission(Permission.DOCUMENTS_REVIEW)],
)
def override_classification(
    document_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: ClassificationOverrideRequest,
) -> DocumentDetailResponse:
    doc = session.exec(
        select(Document).where(
            Document.id == document_id, Document.tenant_id == ctx.tenant.id
        )
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    dt = session.exec(
        select(DocumentType).where(
            DocumentType.id == payload.document_type_id,
            DocumentType.tenant_id == ctx.tenant.id,
        )
    ).first()
    if not dt:
        raise HTTPException(status_code=404, detail="Document type not found")

    doc.document_type_id = dt.id
    doc.updated_at = utcnow()
    session.add(doc)
    session.add(
        Prediction(
            tenant_id=ctx.tenant.id,
            document_id=doc.id,
            document_type_id=dt.id,
            predicted_label=dt.slug,
            confidence=1.0,
            probabilities_json={dt.slug: 1.0},
            classifier_source="manual",
            model_version="human-override",
            provider_mode="manual",
            is_human_override=True,
        )
    )
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="document.classification_overridden",
        resource_type="document",
        resource_id=str(doc.id),
        correlation_id=ctx.correlation_id,
        details={"document_type_slug": dt.slug},
    )
    session.commit()
    return get_document_detail(document_id, session, ctx)


@router.post(
    "/{document_id}/reprocess",
    response_model=DocumentIngestAck,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[require_permission(Permission.DOCUMENTS_WRITE)],
)
def reprocess_document(
    document_id: uuid.UUID, session: SessionDep, ctx: ActiveTenantContext
) -> DocumentIngestAck:
    doc = session.exec(
        select(Document).where(
            Document.id == document_id, Document.tenant_id == ctx.tenant.id
        )
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    job = ProcessingJob(
        tenant_id=ctx.tenant.id,
        document_id=doc.id,
        correlation_id=ctx.correlation_id,
        status="queued",
        provider_mode=settings.DISPATCH_PROVIDER_MODE,
    )
    doc.status = "queued"
    doc.updated_at = utcnow()
    session.add(job)
    session.add(doc)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="document.reprocess_requested",
        resource_type="document",
        resource_id=str(doc.id),
        correlation_id=ctx.correlation_id,
    )
    session.commit()

    _dispatch_processing_job(
        session, tenant_id=ctx.tenant.id, document_id=doc.id, job_id=job.id
    )
    return DocumentIngestAck(
        document_id=doc.id,
        processing_job_id=job.id,
        status="accepted",
        is_duplicate=doc.is_duplicate,
        duplicate_of_id=doc.duplicate_of_id,
        sha256_checksum=doc.sha256_checksum,
    )
