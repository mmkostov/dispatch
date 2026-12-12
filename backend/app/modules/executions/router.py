import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import desc, func
from sqlmodel import col, select

from app.core.deps import ActiveTenantContext, SessionDep, require_permission
from app.core.rbac import Permission
from app.db.models import Execution, ExecutionStep, utcnow
from app.modules.audit.router import record_audit_event
from app.modules.executions.service import run_execution

router = APIRouter(prefix="/executions", tags=["executions"])


class ExecutionStepResponse(BaseModel):
    id: uuid.UUID
    node_id: str
    node_type: str
    node_label: str
    status: str
    attempt: int
    input_json: dict[str, Any]
    output_json: dict[str, Any]
    error_message: str | None
    started_at: datetime | None
    completed_at: datetime | None


class ExecutionResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    workflow_id: uuid.UUID
    workflow_version: int
    document_id: uuid.UUID | None
    correlation_id: str
    status: str
    current_node_id: str | None
    error_message: str | None
    retry_count: int
    started_at: datetime | None
    completed_at: datetime | None
    created_at: datetime


class ExecutionDetailResponse(ExecutionResponse):
    context_json: dict[str, Any]
    steps: list[ExecutionStepResponse]


class ExecutionListResponse(BaseModel):
    items: list[ExecutionResponse]
    total: int
    limit: int
    offset: int


@router.get(
    "",
    response_model=ExecutionListResponse,
    dependencies=[require_permission(Permission.EXECUTIONS_READ)],
)
def list_executions(
    session: SessionDep,
    ctx: ActiveTenantContext,
    status_filter: str | None = Query(default=None, alias="status"),
    workflow_id: uuid.UUID | None = None,
    document_id: uuid.UUID | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> ExecutionListResponse:
    stmt = select(Execution).where(Execution.tenant_id == ctx.tenant.id)
    count_stmt = select(func.count()).select_from(Execution).where(
        Execution.tenant_id == ctx.tenant.id
    )
    if status_filter:
        stmt = stmt.where(Execution.status == status_filter)
        count_stmt = count_stmt.where(Execution.status == status_filter)
    if workflow_id:
        stmt = stmt.where(Execution.workflow_id == workflow_id)
        count_stmt = count_stmt.where(Execution.workflow_id == workflow_id)
    if document_id:
        stmt = stmt.where(Execution.document_id == document_id)
        count_stmt = count_stmt.where(Execution.document_id == document_id)

    total = int(session.exec(count_stmt).one())
    rows = session.exec(
        stmt.order_by(desc(col(Execution.created_at))).offset(offset).limit(limit)
    ).all()
    return ExecutionListResponse(
        items=[ExecutionResponse.model_validate(r, from_attributes=True) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{execution_id}",
    response_model=ExecutionDetailResponse,
    dependencies=[require_permission(Permission.EXECUTIONS_READ)],
)
def get_execution(
    execution_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
) -> ExecutionDetailResponse:
    row = session.exec(
        select(Execution).where(
            Execution.id == execution_id, Execution.tenant_id == ctx.tenant.id
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Execution not found")

    steps = session.exec(
        select(ExecutionStep)
        .where(
            ExecutionStep.execution_id == row.id,
            ExecutionStep.tenant_id == ctx.tenant.id,
        )
        .order_by(col(ExecutionStep.created_at))
    ).all()
    base = ExecutionResponse.model_validate(row, from_attributes=True)
    return ExecutionDetailResponse(
        **base.model_dump(),
        context_json=row.context_json,
        steps=[ExecutionStepResponse.model_validate(s, from_attributes=True) for s in steps],
    )


@router.post(
    "/{execution_id}/retry",
    response_model=ExecutionResponse,
    dependencies=[require_permission(Permission.EXECUTIONS_MANAGE)],
)
def retry_execution(
    execution_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
) -> ExecutionResponse:
    row = session.exec(
        select(Execution).where(
            Execution.id == execution_id, Execution.tenant_id == ctx.tenant.id
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Execution not found")
    if row.status not in {"failed", "retrying", "awaiting_reconciliation"}:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot retry execution in status '{row.status}'",
        )

    row.retry_count += 1
    row.status = "retrying"
    session.add(row)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="execution.retried",
        resource_type="execution",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
        details={"retry_count": row.retry_count},
    )
    updated = run_execution(session, row)
    session.commit()
    session.refresh(updated)
    return ExecutionResponse.model_validate(updated, from_attributes=True)


@router.post(
    "/{execution_id}/cancel",
    response_model=ExecutionResponse,
    dependencies=[require_permission(Permission.EXECUTIONS_MANAGE)],
)
def cancel_execution(
    execution_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
) -> ExecutionResponse:
    row = session.exec(
        select(Execution).where(
            Execution.id == execution_id, Execution.tenant_id == ctx.tenant.id
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Execution not found")
    if row.status in {"completed", "cancelled"}:
        raise HTTPException(status_code=400, detail=f"Execution is already {row.status}")

    row.status = "cancelled"
    row.completed_at = utcnow()
    row.updated_at = utcnow()
    session.add(row)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="execution.cancelled",
        resource_type="execution",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
    )
    session.commit()
    session.refresh(row)
    return ExecutionResponse.model_validate(row, from_attributes=True)


class ReconcileRequest(BaseModel):
    outcome: str = "completed"  # completed | failed
    note: str = ""


@router.post(
    "/{execution_id}/reconcile",
    response_model=ExecutionResponse,
    dependencies=[require_permission(Permission.EXECUTIONS_MANAGE)],
)
def reconcile_execution(
    execution_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: ReconcileRequest,
) -> ExecutionResponse:
    row = session.exec(
        select(Execution).where(
            Execution.id == execution_id, Execution.tenant_id == ctx.tenant.id
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Execution not found")
    if row.status != "awaiting_reconciliation":
        raise HTTPException(
            status_code=400,
            detail="Only executions in 'awaiting_reconciliation' state can be reconciled",
        )
    if payload.outcome not in {"completed", "failed"}:
        raise HTTPException(status_code=400, detail="Outcome must be 'completed' or 'failed'")

    row.status = payload.outcome
    row.completed_at = utcnow()
    row.updated_at = utcnow()
    if payload.note:
        row.error_message = payload.note if payload.outcome == "failed" else None
    session.add(row)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="execution.reconciled",
        resource_type="execution",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
        details={"outcome": payload.outcome, "note": payload.note},
    )
    session.commit()
    session.refresh(row)
    return ExecutionResponse.model_validate(row, from_attributes=True)
