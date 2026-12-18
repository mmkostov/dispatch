import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlmodel import col, select

from app.core.deps import ActiveTenantContext, SessionDep, require_permission
from app.core.rbac import Permission
from app.db.models import Workflow, WorkflowVersion, utcnow
from app.modules.audit.router import record_audit_event
from app.modules.workflows.engine import (
    simulate_workflow_dry_run,
    validate_workflow_dag,
)

router = APIRouter(prefix="/workflows", tags=["workflows"])


class WorkflowCreate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    description: str = ""
    document_type_id: uuid.UUID | None = None
    trigger_event: str = "document.processed"
    draft_definition: dict[str, Any] = Field(default_factory=dict)
    retry_policy: dict[str, Any] = Field(
        default_factory=lambda: {"max_retries": 3, "backoff_seconds": 5, "jitter": True}
    )


class WorkflowUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = None
    document_type_id: uuid.UUID | None = None
    trigger_event: str | None = None
    draft_definition: dict[str, Any] | None = None
    retry_policy: dict[str, Any] | None = None


class WorkflowResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    description: str
    document_type_id: uuid.UUID | None
    trigger_event: str
    status: str
    active_version: int | None
    draft_definition: dict[str, Any]
    retry_policy: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class WorkflowVersionResponse(BaseModel):
    id: uuid.UUID
    workflow_id: uuid.UUID
    version_number: int
    definition_json: dict[str, Any]
    published_at: datetime


class WorkflowTestRequest(BaseModel):
    sample_context: dict[str, Any] = Field(default_factory=dict)
    definition_override: dict[str, Any] | None = None


@router.get(
    "",
    response_model=list[WorkflowResponse],
    dependencies=[require_permission(Permission.WORKFLOWS_READ)],
)
def list_workflows(
    session: SessionDep, ctx: ActiveTenantContext
) -> list[WorkflowResponse]:
    rows = session.exec(
        select(Workflow)
        .where(Workflow.tenant_id == ctx.tenant.id)
        .order_by(desc(col(Workflow.updated_at)))
    ).all()
    return [WorkflowResponse.model_validate(r, from_attributes=True) for r in rows]


@router.get(
    "/{workflow_id}",
    response_model=WorkflowResponse,
    dependencies=[require_permission(Permission.WORKFLOWS_READ)],
)
def get_workflow(
    workflow_id: uuid.UUID, session: SessionDep, ctx: ActiveTenantContext
) -> WorkflowResponse:
    row = session.exec(
        select(Workflow).where(
            Workflow.id == workflow_id, Workflow.tenant_id == ctx.tenant.id
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return WorkflowResponse.model_validate(row, from_attributes=True)


@router.post(
    "",
    response_model=WorkflowResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[require_permission(Permission.WORKFLOWS_WRITE)],
)
def create_workflow(
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: WorkflowCreate,
) -> WorkflowResponse:
    default_def = payload.draft_definition or {
        "nodes": [
            {
                "id": "trigger-1",
                "type": "trigger",
                "position": {"x": 250, "y": 40},
                "data": {"label": "Document Processed", "config": {"event": payload.trigger_event}},
            },
            {
                "id": "end-1",
                "type": "end",
                "position": {"x": 250, "y": 240},
                "data": {"label": "Complete", "config": {"outcome": "completed"}},
            },
        ],
        "edges": [{"id": "e-1", "source": "trigger-1", "target": "end-1"}],
    }
    row = Workflow(
        tenant_id=ctx.tenant.id,
        name=payload.name.strip(),
        description=payload.description,
        document_type_id=payload.document_type_id,
        trigger_event=payload.trigger_event,
        draft_definition=default_def,
        retry_policy=payload.retry_policy,
        created_by=ctx.user.id,
    )
    session.add(row)
    session.flush()
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="workflow.created",
        resource_type="workflow",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
        details={"name": row.name},
    )
    session.commit()
    session.refresh(row)
    return WorkflowResponse.model_validate(row, from_attributes=True)


@router.patch(
    "/{workflow_id}",
    response_model=WorkflowResponse,
    dependencies=[require_permission(Permission.WORKFLOWS_WRITE)],
)
def update_workflow(
    workflow_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: WorkflowUpdate,
) -> WorkflowResponse:
    row = session.exec(
        select(Workflow).where(
            Workflow.id == workflow_id, Workflow.tenant_id == ctx.tenant.id
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Workflow not found")

    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(row, k, v)
    row.updated_at = utcnow()
    session.add(row)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="workflow.updated",
        resource_type="workflow",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
    )
    session.commit()
    session.refresh(row)
    return WorkflowResponse.model_validate(row, from_attributes=True)


@router.delete(
    "/{workflow_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[require_permission(Permission.WORKFLOWS_WRITE)],
)
def delete_workflow(
    workflow_id: uuid.UUID, session: SessionDep, ctx: ActiveTenantContext
) -> None:
    row = session.exec(
        select(Workflow).where(
            Workflow.id == workflow_id, Workflow.tenant_id == ctx.tenant.id
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Workflow not found")
    row.status = "archived"
    row.updated_at = utcnow()
    session.add(row)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="workflow.archived",
        resource_type="workflow",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
    )
    session.commit()


@router.post(
    "/{workflow_id}/publish",
    response_model=WorkflowVersionResponse,
    dependencies=[require_permission(Permission.WORKFLOWS_WRITE)],
)
def publish_workflow(
    workflow_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
) -> WorkflowVersionResponse:
    row = session.exec(
        select(Workflow).where(
            Workflow.id == workflow_id, Workflow.tenant_id == ctx.tenant.id
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Workflow not found")

    validation = validate_workflow_dag(row.draft_definition)
    if not validation.is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"message": "Workflow DAG validation failed", "errors": validation.errors},
        )

    latest = session.exec(
        select(WorkflowVersion)
        .where(WorkflowVersion.workflow_id == row.id)
        .order_by(desc(col(WorkflowVersion.version_number)))
    ).first()
    next_ver = (latest.version_number + 1) if latest else 1

    version_row = WorkflowVersion(
        tenant_id=ctx.tenant.id,
        workflow_id=row.id,
        version_number=next_ver,
        definition_json=row.draft_definition,
        published_by=ctx.user.id,
    )
    session.add(version_row)
    row.active_version = next_ver
    row.status = "published"
    row.updated_at = utcnow()
    session.add(row)

    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="workflow.published",
        resource_type="workflow",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
        details={"version": next_ver},
    )
    session.commit()
    session.refresh(version_row)
    return WorkflowVersionResponse.model_validate(version_row, from_attributes=True)


@router.get(
    "/{workflow_id}/versions",
    response_model=list[WorkflowVersionResponse],
    dependencies=[require_permission(Permission.WORKFLOWS_READ)],
)
def list_workflow_versions(
    workflow_id: uuid.UUID, session: SessionDep, ctx: ActiveTenantContext
) -> list[WorkflowVersionResponse]:
    rows = session.exec(
        select(WorkflowVersion)
        .where(
            WorkflowVersion.workflow_id == workflow_id,
            WorkflowVersion.tenant_id == ctx.tenant.id,
        )
        .order_by(desc(col(WorkflowVersion.version_number)))
    ).all()
    return [WorkflowVersionResponse.model_validate(r, from_attributes=True) for r in rows]


@router.post(
    "/{workflow_id}/test",
    dependencies=[require_permission(Permission.WORKFLOWS_READ)],
)
def test_workflow_dry_run(
    workflow_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: WorkflowTestRequest,
) -> dict[str, Any]:
    row = session.exec(
        select(Workflow).where(
            Workflow.id == workflow_id, Workflow.tenant_id == ctx.tenant.id
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Workflow not found")

    definition = payload.definition_override or row.draft_definition
    return simulate_workflow_dry_run(definition, payload.sample_context)
