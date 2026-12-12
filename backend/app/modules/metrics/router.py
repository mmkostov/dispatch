from decimal import Decimal
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import desc, func
from sqlmodel import col, select

from app.core.config import settings
from app.core.deps import ActiveTenantContext, SessionDep, require_permission
from app.core.rbac import Permission
from app.db.models import (
    Approval,
    AuditEvent,
    Document,
    EvaluationRun,
    Execution,
    Prediction,
    ProcessingJob,
)

router = APIRouter(prefix="/metrics", tags=["metrics"])


class OverviewMetricsResponse(BaseModel):
    provider_mode: str
    documents_processed: int
    documents_needs_review: int
    executions_succeeded: int
    executions_failed: int
    executions_awaiting_approval: int
    pending_approvals: int
    automation_rate: float
    avg_processing_latency_ms: float
    estimated_ai_cost_usd: Decimal
    total_llm_tokens: int
    classification_performance: dict[str, Any]
    documents_by_status: dict[str, int]
    executions_by_status: dict[str, int]
    recent_activity: list[dict[str, Any]]


@router.get(
    "",
    response_model=OverviewMetricsResponse,
    dependencies=[require_permission(Permission.METRICS_READ)],
)
def get_overview_metrics(
    session: SessionDep, ctx: ActiveTenantContext
) -> OverviewMetricsResponse:
    tid = ctx.tenant.id

    doc_status_rows = session.exec(
        select(Document.status, func.count())
        .where(Document.tenant_id == tid)
        .group_by(Document.status)
    ).all()
    docs_by_status = {str(s): int(c) for s, c in doc_status_rows}
    total_docs = sum(docs_by_status.values())
    docs_needs_review = docs_by_status.get("needs_review", 0)

    exec_status_rows = session.exec(
        select(Execution.status, func.count())
        .where(Execution.tenant_id == tid)
        .group_by(Execution.status)
    ).all()
    execs_by_status = {str(s): int(c) for s, c in exec_status_rows}
    exec_succeeded = execs_by_status.get("completed", 0)
    exec_failed = execs_by_status.get("failed", 0)
    exec_awaiting = execs_by_status.get("awaiting_approval", 0)

    pending_approvals = int(
        session.exec(
            select(func.count())
            .select_from(Approval)
            .where(Approval.tenant_id == tid, Approval.status == "pending")
        ).one()
    )

    # Automation rate: documents processed/approved without manual review or failure
    automated_docs = docs_by_status.get("processed", 0) + docs_by_status.get("approved", 0)
    automation_rate = round((automated_docs / total_docs) * 100.0, 2) if total_docs else 0.0

    # Latency & AI cost from real ProcessingJob rows
    job_agg = session.exec(
        select(
            func.coalesce(func.avg(ProcessingJob.latency_ms), 0.0),
            func.coalesce(func.sum(ProcessingJob.estimated_cost_usd), Decimal("0.0000")),
            func.coalesce(func.sum(ProcessingJob.tokens_input + ProcessingJob.tokens_output), 0),
        ).where(ProcessingJob.tenant_id == tid, ProcessingJob.status == "completed")
    ).one()
    avg_latency_ms = round(float(job_agg[0] or 0.0), 1)
    total_cost_usd = Decimal(str(job_agg[1] or "0.0000")).quantize(Decimal("0.0001"))
    total_tokens = int(job_agg[2] or 0)

    # Classification performance from latest evaluation run + live predictions
    latest_eval = session.exec(
        select(EvaluationRun)
        .where(EvaluationRun.tenant_id == tid, EvaluationRun.status == "completed")
        .order_by(desc(col(EvaluationRun.created_at)))
    ).first()
    pred_count = int(
        session.exec(
            select(func.count()).select_from(Prediction).where(Prediction.tenant_id == tid)
        ).one()
    )
    avg_conf = float(
        session.exec(
            select(func.coalesce(func.avg(Prediction.confidence), 0.0)).where(
                Prediction.tenant_id == tid
            )
        ).one()
        or 0.0
    )
    cls_perf = {
        "total_predictions": pred_count,
        "average_confidence": round(avg_conf, 4),
        "latest_eval_accuracy": latest_eval.metrics_json.get("accuracy")
        if latest_eval
        else None,
        "latest_eval_macro_f1": latest_eval.metrics_json.get("macro_f1")
        if latest_eval
        else None,
    }

    recent_events = session.exec(
        select(AuditEvent)
        .where(AuditEvent.tenant_id == tid)
        .order_by(desc(col(AuditEvent.created_at)))
        .limit(12)
    ).all()
    recent_activity = [
        {
            "id": str(ev.id),
            "action": ev.action,
            "resource_type": ev.resource_type,
            "resource_id": ev.resource_id,
            "actor_email": ev.actor_email,
            "created_at": ev.created_at.isoformat(),
        }
        for ev in recent_events
    ]

    return OverviewMetricsResponse(
        provider_mode=settings.DISPATCH_PROVIDER_MODE,
        documents_processed=total_docs,
        documents_needs_review=docs_needs_review,
        executions_succeeded=exec_succeeded,
        executions_failed=exec_failed,
        executions_awaiting_approval=exec_awaiting,
        pending_approvals=pending_approvals,
        automation_rate=automation_rate,
        avg_processing_latency_ms=avg_latency_ms,
        estimated_ai_cost_usd=total_cost_usd,
        total_llm_tokens=total_tokens,
        classification_performance=cls_perf,
        documents_by_status=docs_by_status,
        executions_by_status=execs_by_status,
        recent_activity=recent_activity,
    )
