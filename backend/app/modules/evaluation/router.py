import time
import uuid
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from typing import Any, Literal

import numpy as np
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlmodel import col, select

from app.core.config import settings
from app.core.deps import ActiveTenantContext, SessionDep, require_permission
from app.core.rbac import Permission
from app.db.models import (
    Dataset,
    DocumentType,
    EvaluationRun,
    ExtractionSchema,
    ModelVersion,
    utcnow,
)
from app.infrastructure.providers.llm import get_llm_provider
from app.modules.audit.router import record_audit_event
from app.modules.classification.ml_engine import (
    compute_classification_metrics,
    compute_extraction_metrics,
    detect_dataset_leakage,
    predict_with_model,
    train_text_classifier,
)

eval_router = APIRouter(prefix="/evaluations", tags=["evaluation"])
datasets_router = APIRouter(prefix="/datasets", tags=["evaluation"])
models_router = APIRouter(prefix="/models", tags=["evaluation"])


class DatasetCreate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    description: str = ""
    dataset_type: Literal["training", "validation", "test", "evaluation"] = "evaluation"
    document_type_id: uuid.UUID | None = None
    samples: list[dict[str, Any]] = Field(min_length=1)


class DatasetResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    description: str
    dataset_type: str
    sample_count: int
    leakage_checked: bool
    leakage_warnings: list[str]
    created_at: datetime


class TrainModelRequest(BaseModel):
    dataset_id: uuid.UUID
    name: str = Field(min_length=2, max_length=255)
    algorithm: Literal["tfidf_logreg", "tfidf_svm"] = "tfidf_logreg"
    min_macro_f1_gate: float = Field(default=0.70, ge=0.0, le=1.0)


class ModelVersionResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    version: str
    model_type: str
    algorithm: str
    stage: str
    mlflow_run_id: str | None
    metrics_json: dict[str, Any]
    quality_gate_passed: bool
    promoted_at: datetime | None
    created_at: datetime


class EvaluationCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    dataset_id: uuid.UUID
    model_version_id: uuid.UUID | None = None
    evaluation_type: Literal["classification", "extraction", "end_to_end"] = "classification"
    prompt_version: str = "v1"


class EvaluationRunResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    dataset_id: uuid.UUID
    model_version_id: uuid.UUID | None
    name: str
    evaluation_type: str
    status: str
    prompt_version: str
    provider_mode: str
    mlflow_run_id: str | None
    metrics_json: dict[str, Any]
    item_results_json: list[dict[str, Any]]
    estimated_cost_usd: Decimal
    completed_at: datetime | None
    created_at: datetime


@datasets_router.get(
    "",
    response_model=list[DatasetResponse],
    dependencies=[require_permission(Permission.EVALUATION_READ)],
)
def list_datasets(session: SessionDep, ctx: ActiveTenantContext) -> list[DatasetResponse]:
    rows = session.exec(
        select(Dataset)
        .where(Dataset.tenant_id == ctx.tenant.id)
        .order_by(desc(col(Dataset.created_at)))
    ).all()
    return [DatasetResponse.model_validate(r, from_attributes=True) for r in rows]


@datasets_router.post(
    "",
    response_model=DatasetResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[require_permission(Permission.EVALUATION_WRITE)],
)
def create_dataset(
    session: SessionDep, ctx: ActiveTenantContext, payload: DatasetCreate
) -> DatasetResponse:
    warnings = detect_dataset_leakage(payload.samples)
    ds = Dataset(
        tenant_id=ctx.tenant.id,
        name=payload.name.strip(),
        description=payload.description,
        dataset_type=payload.dataset_type,
        document_type_id=payload.document_type_id,
        samples_json=payload.samples,
        sample_count=len(payload.samples),
        leakage_checked=True,
        leakage_warnings=warnings,
        created_by=ctx.user.id,
    )
    session.add(ds)
    session.flush()
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="dataset.created",
        resource_type="dataset",
        resource_id=str(ds.id),
        correlation_id=ctx.correlation_id,
        details={"sample_count": ds.sample_count, "leakage_warnings": len(warnings)},
    )
    session.commit()
    session.refresh(ds)
    return DatasetResponse.model_validate(ds, from_attributes=True)


@models_router.get(
    "",
    response_model=list[ModelVersionResponse],
    dependencies=[require_permission(Permission.EVALUATION_READ)],
)
def list_models(
    session: SessionDep, ctx: ActiveTenantContext
) -> list[ModelVersionResponse]:
    rows = session.exec(
        select(ModelVersion)
        .where(ModelVersion.tenant_id == ctx.tenant.id)
        .order_by(desc(col(ModelVersion.created_at)))
    ).all()
    return [ModelVersionResponse.model_validate(r, from_attributes=True) for r in rows]


@models_router.post(
    "/train",
    response_model=ModelVersionResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[require_permission(Permission.EVALUATION_WRITE)],
)
def train_model(
    session: SessionDep, ctx: ActiveTenantContext, payload: TrainModelRequest
) -> ModelVersionResponse:
    ds = session.exec(
        select(Dataset).where(
            Dataset.id == payload.dataset_id, Dataset.tenant_id == ctx.tenant.id
        )
    ).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found")

    existing_count = len(
        session.exec(
            select(ModelVersion).where(
                ModelVersion.tenant_id == ctx.tenant.id,
                ModelVersion.name == payload.name.strip(),
            )
        ).all()
    )
    version = f"v{existing_count + 1}"

    try:
        report = train_text_classifier(
            ds.samples_json,
            tenant_id=str(ctx.tenant.id),
            model_name=payload.name.strip().lower().replace(" ", "-"),
            version=version,
            algorithm=payload.algorithm,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    gate_passed = report.macro_f1 >= payload.min_macro_f1_gate
    mv = ModelVersion(
        tenant_id=ctx.tenant.id,
        name=payload.name.strip(),
        version=version,
        model_type="traditional_ml",
        algorithm=payload.algorithm,
        stage="staging",
        artifact_uri=report.artifact_path,
        mlflow_run_id=report.mlflow_run_id,
        metrics_json={
            "accuracy": report.accuracy,
            "macro_f1": report.macro_f1,
            "precision": report.precision,
            "recall": report.recall,
            "cv_mean_f1": report.cv_mean_f1,
            "sample_count": report.sample_count,
            "classes": report.classes,
            "min_macro_f1_gate": payload.min_macro_f1_gate,
        },
        quality_gate_passed=gate_passed,
    )
    session.add(mv)
    session.flush()
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="model.trained",
        resource_type="model_version",
        resource_id=str(mv.id),
        correlation_id=ctx.correlation_id,
        details={"version": version, "macro_f1": report.macro_f1, "gate_passed": gate_passed},
    )
    session.commit()
    session.refresh(mv)
    return ModelVersionResponse.model_validate(mv, from_attributes=True)


@models_router.post(
    "/{model_id}/promote",
    response_model=ModelVersionResponse,
    dependencies=[require_permission(Permission.MODELS_PROMOTE)],
)
def promote_model(
    model_id: uuid.UUID, session: SessionDep, ctx: ActiveTenantContext
) -> ModelVersionResponse:
    mv = session.exec(
        select(ModelVersion).where(
            ModelVersion.id == model_id, ModelVersion.tenant_id == ctx.tenant.id
        )
    ).first()
    if not mv:
        raise HTTPException(status_code=404, detail="Model version not found")
    if not mv.quality_gate_passed:
        raise HTTPException(
            status_code=400,
            detail="Model version cannot be promoted to production because it did not pass quality gates.",
        )

    # Demote previous production models of the same type
    prev_prod = session.exec(
        select(ModelVersion).where(
            ModelVersion.tenant_id == ctx.tenant.id,
            ModelVersion.model_type == mv.model_type,
            ModelVersion.stage == "production",
        )
    ).all()
    for p in prev_prod:
        p.stage = "archived"
        session.add(p)

    mv.stage = "production"
    mv.promoted_by = ctx.user.id
    mv.promoted_at = utcnow()
    session.add(mv)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="model.promoted_to_production",
        resource_type="model_version",
        resource_id=str(mv.id),
        correlation_id=ctx.correlation_id,
        details={"name": mv.name, "version": mv.version},
    )
    session.commit()
    session.refresh(mv)
    return ModelVersionResponse.model_validate(mv, from_attributes=True)


@eval_router.get(
    "",
    response_model=list[EvaluationRunResponse],
    dependencies=[require_permission(Permission.EVALUATION_READ)],
)
def list_evaluations(
    session: SessionDep, ctx: ActiveTenantContext
) -> list[EvaluationRunResponse]:
    rows = session.exec(
        select(EvaluationRun)
        .where(EvaluationRun.tenant_id == ctx.tenant.id)
        .order_by(desc(col(EvaluationRun.created_at)))
    ).all()
    return [EvaluationRunResponse.model_validate(r, from_attributes=True) for r in rows]


@eval_router.post(
    "",
    response_model=EvaluationRunResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[require_permission(Permission.EVALUATION_WRITE)],
)
def run_evaluation(
    session: SessionDep, ctx: ActiveTenantContext, payload: EvaluationCreateRequest
) -> EvaluationRunResponse:
    ds = session.exec(
        select(Dataset).where(
            Dataset.id == payload.dataset_id, Dataset.tenant_id == ctx.tenant.id
        )
    ).first()
    if not ds:
        raise HTTPException(status_code=404, detail="Dataset not found")

    mv: ModelVersion | None = None
    if payload.model_version_id:
        mv = session.exec(
            select(ModelVersion).where(
                ModelVersion.id == payload.model_version_id,
                ModelVersion.tenant_id == ctx.tenant.id,
            )
        ).first()

    doc_types = list(
        session.exec(
            select(DocumentType).where(
                DocumentType.tenant_id == ctx.tenant.id,
                DocumentType.is_active == True,  # noqa: E712
            )
        ).all()
    )
    candidates = [
        {
            "slug": dt.slug,
            "name": dt.name,
            "description": dt.description,
            "classification_examples": dt.classification_examples,
        }
        for dt in doc_types
    ]
    dt_by_slug = {dt.slug: dt for dt in doc_types}
    llm = get_llm_provider()

    samples = [s for s in ds.samples_json if s.get("split") == "test"] or ds.samples_json
    y_true: list[str] = []
    y_pred: list[str] = []
    expected_ext: list[dict[str, Any]] = []
    predicted_ext: list[dict[str, Any]] = []
    latencies_ms: list[float] = []
    item_results: list[dict[str, Any]] = []
    total_tokens = 0
    total_cost = Decimal("0.0000")
    provider_mode: str = settings.DISPATCH_PROVIDER_MODE

    for idx, sample in enumerate(samples):
        text = str(sample.get("text", ""))
        true_label = str(sample.get("label", "unknown"))
        t0 = time.perf_counter()

        if mv and mv.artifact_uri and Path(mv.artifact_uri).exists():
            pred_label, conf, _ = predict_with_model(mv.artifact_uri, text)
            provider_mode = "local_ml"
        else:
            cls_res = llm.classify(text, candidates)
            pred_label, conf = cls_res.label, cls_res.confidence
            total_tokens += cls_res.tokens_input + cls_res.tokens_output
            total_cost += cls_res.estimated_cost_usd
            provider_mode = cls_res.provider_mode

        extracted: dict[str, Any] = {}
        if payload.evaluation_type in {"extraction", "end_to_end"} and sample.get("expected_fields"):
            dt = dt_by_slug.get(true_label)
            if dt and dt.active_schema_id:
                schema = session.get(ExtractionSchema, dt.active_schema_id)
                if schema:
                    ext_res = llm.extract_structured(
                        text, schema.json_schema, schema.fields_definition
                    )
                    extracted = ext_res.data
                    total_tokens += ext_res.tokens_input + ext_res.tokens_output
                    total_cost += ext_res.estimated_cost_usd
                    expected_ext.append(sample["expected_fields"])
                    predicted_ext.append(extracted)

        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        latencies_ms.append(elapsed_ms)
        y_true.append(true_label)
        y_pred.append(pred_label)
        item_results.append(
            {
                "index": idx,
                "expected_label": true_label,
                "predicted_label": pred_label,
                "correct": true_label == pred_label,
                "confidence": conf,
                "latency_ms": elapsed_ms,
                "text_preview": text[:140],
                "extracted": extracted if extracted else None,
            }
        )

    cls_metrics = compute_classification_metrics(y_true, y_pred)
    ext_metrics = (
        compute_extraction_metrics(expected_ext, predicted_ext) if expected_ext else {}
    )
    p50 = round(float(np.percentile(latencies_ms, 50)), 2) if latencies_ms else 0.0
    p95 = round(float(np.percentile(latencies_ms, 95)), 2) if latencies_ms else 0.0

    metrics_payload = {
        **cls_metrics,
        **ext_metrics,
        "p50_latency_ms": p50,
        "p95_latency_ms": p95,
        "total_tokens": total_tokens,
        "cost_per_document_usd": float(
            (total_cost / len(samples)).quantize(Decimal("0.0001"))
        )
        if samples
        else 0.0,
        "sample_count": len(samples),
    }

    run = EvaluationRun(
        tenant_id=ctx.tenant.id,
        dataset_id=ds.id,
        model_version_id=mv.id if mv else None,
        name=payload.name.strip(),
        evaluation_type=payload.evaluation_type,
        status="completed",
        prompt_version=payload.prompt_version,
        provider_mode=provider_mode,
        metrics_json=metrics_payload,
        item_results_json=item_results,
        estimated_cost_usd=total_cost,
        created_by=ctx.user.id,
        completed_at=utcnow(),
    )
    session.add(run)
    session.flush()
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="evaluation.completed",
        resource_type="evaluation_run",
        resource_id=str(run.id),
        correlation_id=ctx.correlation_id,
        details=cls_metrics,
    )
    session.commit()
    session.refresh(run)
    return EvaluationRunResponse.model_validate(run, from_attributes=True)
