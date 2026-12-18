import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import desc, func
from sqlmodel import Session, col, select

from app.core.deps import ActiveTenantContext, SessionDep, require_permission
from app.core.rbac import Permission
from app.db.models import AuditEvent


def record_audit_event(
    session: Session,
    *,
    tenant_id: uuid.UUID,
    action: str,
    resource_type: str,
    resource_id: str = "",
    actor_user_id: uuid.UUID | None = None,
    actor_email: str = "system",
    correlation_id: str = "",
    details: dict[str, Any] | None = None,
) -> AuditEvent:
    """Append-only audit event writer."""
    event = AuditEvent(
        tenant_id=tenant_id,
        actor_user_id=actor_user_id,
        actor_email=actor_email,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id),
        correlation_id=correlation_id,
        details_json=details or {},
    )
    session.add(event)
    return event


class AuditEventResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    actor_user_id: uuid.UUID | None
    actor_email: str
    action: str
    resource_type: str
    resource_id: str
    correlation_id: str
    details_json: dict[str, Any]
    created_at: datetime


class AuditEventListResponse(BaseModel):
    items: list[AuditEventResponse]
    total: int
    limit: int
    offset: int


router = APIRouter(prefix="/audit-events", tags=["audit"])


@router.get(
    "",
    response_model=AuditEventListResponse,
    dependencies=[require_permission(Permission.AUDIT_READ)],
)
def list_audit_events(
    session: SessionDep,
    ctx: ActiveTenantContext,
    action: str | None = None,
    resource_type: str | None = None,
    correlation_id: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> AuditEventListResponse:
    stmt = select(AuditEvent).where(AuditEvent.tenant_id == ctx.tenant.id)
    count_stmt = select(func.count()).select_from(AuditEvent).where(
        AuditEvent.tenant_id == ctx.tenant.id
    )
    if action:
        stmt = stmt.where(AuditEvent.action.contains(action))  # type: ignore[attr-defined]
        count_stmt = count_stmt.where(AuditEvent.action.contains(action))  # type: ignore[attr-defined]
    if resource_type:
        stmt = stmt.where(AuditEvent.resource_type == resource_type)
        count_stmt = count_stmt.where(AuditEvent.resource_type == resource_type)
    if correlation_id:
        stmt = stmt.where(AuditEvent.correlation_id == correlation_id)
        count_stmt = count_stmt.where(AuditEvent.correlation_id == correlation_id)

    total = int(session.exec(count_stmt).one())
    rows = list(
        session.exec(
            stmt.order_by(desc(col(AuditEvent.created_at))).offset(offset).limit(limit)
        ).all()
    )
    return AuditEventListResponse(
        items=[AuditEventResponse.model_validate(r, from_attributes=True) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )
