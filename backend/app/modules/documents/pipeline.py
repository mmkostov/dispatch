import time
import uuid
from decimal import Decimal
from typing import Any

from sqlmodel import Session, select

from app.core.observability import (
    DOCUMENT_PROCESSING_DURATION_SECONDS,
    DOCUMENTS_PROCESSED_TOTAL,
    LLM_TOKENS_TOTAL,
)
from app.db.models import (
    Document,
    DocumentType,
    DocumentVersion,
    ExtractedField,
    ExtractionSchema,
    Prediction,
    ProcessingJob,
    Workflow,
    utcnow,
)
from app.infrastructure.providers.llm import get_llm_provider
from app.infrastructure.providers.ocr import extract_document_content
from app.infrastructure.providers.storage import get_storage_provider
from app.modules.audit.router import record_audit_event
from app.modules.classification.service import classify_document_hybrid
from app.modules.executions.service import start_workflow_execution
from app.modules.extraction.validator import validate_extracted_payload


def process_document_pipeline(
    session: Session,
    *,
    tenant_id: uuid.UUID,
    document_id: uuid.UUID,
    job_id: uuid.UUID,
) -> ProcessingJob:
    """
    Full synchronous processing pipeline invoked by Celery workers (or eagerly in tests):
      1. Restore & verify tenant ownership of Document and ProcessingJob.
      2. Fetch original bytes from ObjectStorageProvider.
      3. Run local parser or Azure AI Document Intelligence (OCR + layout + language).
      4. Run hybrid classification (Traditional ML -> LLM fallback).
      5. Run dynamic structured extraction against the active published ExtractionSchema.
      6. Run independent deterministic schema & business-rule validation.
      7. Persist DocumentVersion, Prediction, ExtractedField rows and job metrics.
      8. Trigger matching published workflows for this document type.
    """
    doc = session.exec(
        select(Document).where(Document.id == document_id, Document.tenant_id == tenant_id)
    ).first()
    job = session.exec(
        select(ProcessingJob).where(
            ProcessingJob.id == job_id, ProcessingJob.tenant_id == tenant_id
        )
    ).first()
    if not doc or not job:
        raise ValueError("Document or ProcessingJob not found for tenant")

    start = time.perf_counter()
    job.status = "running"
    job.started_at = utcnow()
    job.attempt_count += 1
    job.current_stage = "ocr"
    doc.status = "processing"
    session.add(job)
    session.add(doc)
    session.flush()

    try:
        # 1. Fetch content & extract text/layout
        raw_bytes = get_storage_provider().get_bytes(doc.storage_key)
        ocr_result = extract_document_content(raw_bytes, doc.mime_type, doc.filename)
        doc.language = ocr_result.language
        job.ocr_provider = ocr_result.provider_name
        job.checkpoints_json = {**job.checkpoints_json, "ocr": "completed"}

        # 2. Hybrid classification
        job.current_stage = "classification"
        cls_out = classify_document_hybrid(
            session, tenant_id=tenant_id, text=ocr_result.text
        )
        matched_dt: DocumentType | None = cls_out.document_type
        if matched_dt:
            doc.document_type_id = matched_dt.id

        prediction = Prediction(
            tenant_id=tenant_id,
            document_id=doc.id,
            document_type_id=matched_dt.id if matched_dt else None,
            predicted_label=cls_out.predicted_label,
            confidence=cls_out.confidence,
            probabilities_json=cls_out.probabilities,
            classifier_source=cls_out.classifier_source,
            model_version=cls_out.model_version,
            provider_mode=cls_out.provider_mode,
        )
        session.add(prediction)

        tokens_in = cls_out.tokens_input
        tokens_out = cls_out.tokens_output
        total_cost: Decimal = cls_out.estimated_cost_usd
        llm_model = cls_out.model_version
        provider_mode = cls_out.provider_mode

        # 3. Dynamic structured extraction
        job.current_stage = "extraction"
        extracted_data: dict[str, Any] = {}
        evidence: dict[str, dict[str, Any]] = {}
        validation_errors: list[dict[str, Any]] = []
        field_outcomes = []

        active_schema: ExtractionSchema | None = None
        if matched_dt and matched_dt.active_schema_id:
            active_schema = session.exec(
                select(ExtractionSchema).where(
                    ExtractionSchema.id == matched_dt.active_schema_id,
                    ExtractionSchema.tenant_id == tenant_id,
                )
            ).first()

        if matched_dt and active_schema:
            llm = get_llm_provider()
            ext_res = llm.extract_structured(
                ocr_result.text,
                active_schema.json_schema,
                active_schema.fields_definition,
            )
            extracted_data = ext_res.data
            evidence = ext_res.evidence
            tokens_in += ext_res.tokens_input
            tokens_out += ext_res.tokens_output
            total_cost += ext_res.estimated_cost_usd
            llm_model = ext_res.model or llm_model
            provider_mode = ext_res.provider_mode

            # 4. Independent deterministic validation
            job.current_stage = "validation"
            val_report = validate_extracted_payload(
                extracted_data=extracted_data,
                fields_definition=active_schema.fields_definition,
                json_schema=active_schema.json_schema,
                validation_rules=matched_dt.validation_rules,
                evidence=evidence,
                document_type_supported=True,
            )
            validation_errors = val_report.errors
            field_outcomes = val_report.field_outcomes
        elif not matched_dt:
            val_report = validate_extracted_payload(
                extracted_data={},
                fields_definition=[],
                json_schema={},
                document_type_supported=False,
            )
            validation_errors = val_report.errors

        # 5. Persist DocumentVersion & ExtractedField rows
        next_ver = doc.current_version
        existing_ver = session.exec(
            select(DocumentVersion).where(
                DocumentVersion.document_id == doc.id,
                DocumentVersion.version_number == next_ver,
            )
        ).first()
        if existing_ver:
            next_ver = doc.current_version + 1
            doc.current_version = next_ver

        doc_version = DocumentVersion(
            tenant_id=tenant_id,
            document_id=doc.id,
            version_number=next_ver,
            extracted_text=ocr_result.text,
            layout_json={
                "pages": ocr_result.pages,
                "tables": ocr_result.tables,
                "paragraphs": ocr_result.paragraphs[:50],
                "key_value_pairs": ocr_result.key_value_pairs[:100],
            },
            structured_data=extracted_data,
            validation_errors=validation_errors,
        )
        session.add(doc_version)

        for outcome in field_outcomes:
            session.add(
                ExtractedField(
                    tenant_id=tenant_id,
                    document_id=doc.id,
                    document_version=next_ver,
                    field_name=outcome.field_name,
                    field_type=outcome.field_type,
                    value_json=outcome.value,
                    source_evidence=evidence.get(outcome.field_name, {}),
                    validation_status=outcome.status,
                    validation_message=outcome.message,
                )
            )

        # Finalise job metrics
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        job.status = "completed"
        job.current_stage = "completed"
        job.provider_mode = provider_mode
        job.llm_model = llm_model
        job.tokens_input = tokens_in
        job.tokens_output = tokens_out
        job.estimated_cost_usd = total_cost
        job.latency_ms = elapsed_ms
        job.completed_at = utcnow()
        job.checkpoints_json = {
            **job.checkpoints_json,
            "classification": cls_out.predicted_label,
            "extraction": "completed",
            "validation_errors": len(validation_errors),
        }

        doc.status = "needs_review" if (validation_errors or not matched_dt) else "processed"
        doc.updated_at = utcnow()
        session.add(job)
        session.add(doc)
        session.flush()

        DOCUMENTS_PROCESSED_TOTAL.labels(
            tenant_id=str(tenant_id),
            status=doc.status,
            provider_mode=provider_mode,
        ).inc()
        DOCUMENT_PROCESSING_DURATION_SECONDS.labels(provider_mode=provider_mode).observe(
            elapsed_ms / 1000.0
        )
        LLM_TOKENS_TOTAL.labels(provider_mode=provider_mode, direction="input").inc(tokens_in)
        LLM_TOKENS_TOTAL.labels(provider_mode=provider_mode, direction="output").inc(tokens_out)

        record_audit_event(
            session,
            tenant_id=tenant_id,
            action="document.processed",
            resource_type="document",
            resource_id=str(doc.id),
            correlation_id=job.correlation_id,
            details={
                "predicted_type": cls_out.predicted_label,
                "confidence": cls_out.confidence,
                "validation_errors": len(validation_errors),
                "provider_mode": provider_mode,
                "latency_ms": elapsed_ms,
            },
        )

        # 6. Trigger matching published workflows (only when classified & no blocking validation errors)
        if matched_dt and doc.status == "processed":
            matching_workflows = session.exec(
                select(Workflow).where(
                    Workflow.tenant_id == tenant_id,
                    Workflow.status == "published",
                    Workflow.active_version != None,  # noqa: E711
                    Workflow.document_type_id == matched_dt.id,
                )
            ).all()
            for wf in matching_workflows:
                start_workflow_execution(
                    session,
                    tenant_id=tenant_id,
                    workflow=wf,
                    document=doc,
                    initial_context={
                        "document_id": str(doc.id),
                        "document_type": matched_dt.slug,
                        "fields": extracted_data,
                        "metadata": doc.metadata_json,
                    },
                    correlation_id=job.correlation_id,
                    idempotency_key=f"doc:{doc.id}:v{next_ver}:wf:{wf.id}",
                )

        session.commit()
        return job

    except Exception as exc:
        job.status = "failed"
        job.error_message = str(exc)
        job.completed_at = utcnow()
        job.latency_ms = int((time.perf_counter() - start) * 1000)
        doc.status = "failed"
        doc.updated_at = utcnow()
        session.add(job)
        session.add(doc)
        session.commit()
        raise
