import uuid
from datetime import datetime

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import desc
from sqlmodel import col, select

from app.core.deps import ActiveTenantContext, SessionDep, require_permission
from app.core.observability import PENDING_APPROVALS_GAUGE
from app.core.rbac import Permission
from app.db.models import Approval, Document, Execution, utcnow
from app.modules.audit.router import record_audit_event
from app.modules.executions.service import run_execution

router = APIRouter(prefix="/approvals", tags=["approvals"])


class ApprovalDecisionRequest(BaseModel):
    comment: str | None = None


class ApprovalResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    execution_id: uuid.UUID
    document_id: uuid.UUID | None
    node_id: str
    title: str
    summary: str
    status: str
    reviewed_document_version: int
    decided_by: uuid.UUID | None
    comment: str | None
    decided_at: datetime | None
    created_at: datetime


@router.get(
    "",
    response_model=list[ApprovalResponse],
    dependencies=[require_permission(Permission.APPROVALS_READ)],
)
def list_approvals(
    session: SessionDep,
    ctx: ActiveTenantContext,
    status_filter: str | None = Query(default=None, alias="status"),
) -> list[ApprovalResponse]:
    stmt = select(Approval).where(Approval.tenant_id == ctx.tenant.id)
    if status_filter:
        stmt = stmt.where(Approval.status == status_filter)
    rows = session.exec(stmt.order_by(desc(col(Approval.created_at)))).all()
    return [ApprovalResponse.model_validate(r, from_attributes=True) for r in rows]


def _decide_approval(
    *,
    approval_id: uuid.UUID,
    decision: str,
    comment: str | None,
    session: SessionDep,
    ctx: ActiveTenantContext,
) -> ApprovalResponse:
    approval = session.exec(
        select(Approval).where(
            Approval.id == approval_id, Approval.tenant_id == ctx.tenant.id
        )
    ).first()
    if not approval:
        raise HTTPException(status_code=404, detail="Approval request not found")
    if approval.status != "pending":
        raise HTTPException(
            status_code=400, detail=f"Approval has already been {approval.status}"
        )

    doc_ver = approval.reviewed_document_version
    if approval.document_id:
        doc = session.get(Document, approval.document_id)
        if doc and doc.tenant_id == ctx.tenant.id:
            doc_ver = doc.current_version
            doc.status = "approved" if decision == "approved" else "rejected"
            doc.updated_at = utcnow()
            session.add(doc)

    approval.status = decision
    approval.decided_by = ctx.user.id
    approval.decided_at = utcnow()
    approval.reviewed_document_version = doc_ver
    approval.comment = comment
    session.add(approval)
    PENDING_APPROVALS_GAUGE.dec()

    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action=f"approval.{decision}",
        resource_type="approval",
        resource_id=str(approval.id),
        correlation_id=ctx.correlation_id,
        details={
            "execution_id": str(approval.execution_id),
            "document_version": doc_ver,
            "comment": comment,
        },
    )

    execution = session.exec(
        select(Execution).where(
            Execution.id == approval.execution_id,
            Execution.tenant_id == ctx.tenant.id,
        )
    ).first()
    if execution and execution.status == "awaiting_approval":
        run_execution(
            session,
            execution,
            resume_after_node_id=approval.node_id,
            approval_decision=decision,
        )

    session.commit()
    session.refresh(approval)
    return ApprovalResponse.model_validate(approval, from_attributes=True)


@router.post(
    "/{approval_id}/approve",
    response_model=ApprovalResponse,
    dependencies=[require_permission(Permission.APPROVALS_DECIDE)],
)
def approve_request(
    approval_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: ApprovalDecisionRequest | None = None,
) -> ApprovalResponse:
    return _decide_approval(
        approval_id=approval_id,
        decision="approved",
        comment=payload.comment if payload else None,
        session=session,
        ctx=ctx,
    )


@router.post(
    "/{approval_id}/reject",
    response_model=ApprovalResponse,
    dependencies=[require_permission(Permission.APPROVALS_DECIDE)],
)
def reject_request(
    approval_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: ApprovalDecisionRequest | None = None,
) -> ApprovalResponse:
    return _decide_approval(
        approval_id=approval_id,
        decision="rejected",
        comment=payload.comment if payload else None,
        session=session,
        ctx=ctx,
    )
