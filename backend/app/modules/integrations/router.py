import uuid
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlmodel import select

from app.core.deps import ActiveTenantContext, SessionDep, require_permission
from app.core.rbac import Permission
from app.core.security import validate_egress_url
from app.db.models import Integration, utcnow
from app.infrastructure.providers.secrets import get_secret_provider
from app.modules.audit.router import record_audit_event
from app.modules.integrations.service import invoke_integration, render_payload_template

router = APIRouter(prefix="/integrations", tags=["integrations"])

ConnectorType = Literal[
    "power_automate",
    "rest_api",
    "webhook",
    "microsoft_teams",
    "microsoft_outlook",
    "sharepoint",
]
AuthType = Literal["none", "api_key", "bearer", "oauth2", "webhook_signature"]


class IntegrationCreate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    connector_type: ConnectorType
    endpoint_url: str = Field(min_length=8, max_length=1024)
    http_method: Literal["POST", "PUT", "PATCH", "GET"] = "POST"
    auth_type: AuthType = "none"
    secret_value: str | None = Field(default=None, max_length=2048)
    timeout_seconds: int = Field(default=15, ge=1, le=120)
    supports_idempotency: bool = True
    allowed_operations: list[str] = Field(default_factory=lambda: ["invoke"])
    headers_template: dict[str, str] = Field(default_factory=dict)
    payload_template: dict[str, Any] = Field(default_factory=dict)


class IntegrationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    endpoint_url: str | None = Field(default=None, min_length=8, max_length=1024)
    http_method: Literal["POST", "PUT", "PATCH", "GET"] | None = None
    auth_type: AuthType | None = None
    secret_value: str | None = Field(default=None, max_length=2048)
    timeout_seconds: int | None = Field(default=None, ge=1, le=120)
    supports_idempotency: bool | None = None
    headers_template: dict[str, str] | None = None
    payload_template: dict[str, Any] | None = None
    is_active: bool | None = None


class IntegrationResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    connector_type: str
    endpoint_url: str
    http_method: str
    auth_type: str
    has_secret: bool
    timeout_seconds: int
    supports_idempotency: bool
    allowed_operations: list[str]
    headers_template: dict[str, str]
    payload_template: dict[str, Any]
    is_active: bool
    last_tested_at: datetime | None
    last_test_status: str | None
    created_at: datetime


class IntegrationTestRequest(BaseModel):
    sample_context: dict[str, Any] = Field(default_factory=dict)


class IntegrationTestResponse(BaseModel):
    success: bool
    status_code: int | None
    provider_mode: str
    error_message: str | None
    response_body: Any


def _to_response(row: Integration) -> IntegrationResponse:
    return IntegrationResponse(
        id=row.id,
        tenant_id=row.tenant_id,
        name=row.name,
        connector_type=row.connector_type,
        endpoint_url=row.endpoint_url,
        http_method=row.http_method,
        auth_type=row.auth_type,
        has_secret=bool(row.secret_ref),
        timeout_seconds=row.timeout_seconds,
        supports_idempotency=row.supports_idempotency,
        allowed_operations=row.allowed_operations,
        headers_template=row.headers_template,
        payload_template=row.payload_template,
        is_active=row.is_active,
        last_tested_at=row.last_tested_at,
        last_test_status=row.last_test_status,
        created_at=row.created_at,
    )


@router.get(
    "",
    response_model=list[IntegrationResponse],
    dependencies=[require_permission(Permission.INTEGRATIONS_READ)],
)
def list_integrations(
    session: SessionDep, ctx: ActiveTenantContext
) -> list[IntegrationResponse]:
    rows = session.exec(
        select(Integration)
        .where(Integration.tenant_id == ctx.tenant.id)
        .order_by(Integration.name)
    ).all()
    return [_to_response(r) for r in rows]


@router.post(
    "",
    response_model=IntegrationResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[require_permission(Permission.INTEGRATIONS_WRITE)],
)
def create_integration(
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: IntegrationCreate,
) -> IntegrationResponse:
    try:
        validated_url = validate_egress_url(payload.endpoint_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    secret_ref: str | None = None
    if payload.secret_value:
        secret_ref = f"tenant-{ctx.tenant.id}-int-{uuid.uuid4().hex[:12]}"
        get_secret_provider().set_secret(secret_ref, payload.secret_value)

    row = Integration(
        tenant_id=ctx.tenant.id,
        name=payload.name.strip(),
        connector_type=payload.connector_type,
        endpoint_url=validated_url,
        http_method=payload.http_method,
        auth_type=payload.auth_type,
        secret_ref=secret_ref,
        timeout_seconds=payload.timeout_seconds,
        supports_idempotency=payload.supports_idempotency,
        allowed_operations=payload.allowed_operations,
        headers_template=payload.headers_template,
        payload_template=payload.payload_template,
    )
    session.add(row)
    session.flush()
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="integration.created",
        resource_type="integration",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
        details={"name": row.name, "connector_type": row.connector_type},
    )
    session.commit()
    session.refresh(row)
    return _to_response(row)


@router.patch(
    "/{integration_id}",
    response_model=IntegrationResponse,
    dependencies=[require_permission(Permission.INTEGRATIONS_WRITE)],
)
def update_integration(
    integration_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: IntegrationUpdate,
) -> IntegrationResponse:
    row = session.exec(
        select(Integration).where(
            Integration.id == integration_id,
            Integration.tenant_id == ctx.tenant.id,
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Integration not found")

    if payload.endpoint_url is not None:
        try:
            row.endpoint_url = validate_egress_url(payload.endpoint_url)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    if payload.secret_value:
        secret_ref = row.secret_ref or f"tenant-{ctx.tenant.id}-int-{uuid.uuid4().hex[:12]}"
        get_secret_provider().set_secret(secret_ref, payload.secret_value)
        row.secret_ref = secret_ref

    for field_name in (
        "name",
        "http_method",
        "auth_type",
        "timeout_seconds",
        "supports_idempotency",
        "headers_template",
        "payload_template",
        "is_active",
    ):
        val = getattr(payload, field_name)
        if val is not None:
            setattr(row, field_name, val)

    row.updated_at = utcnow()
    session.add(row)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="integration.updated",
        resource_type="integration",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
    )
    session.commit()
    session.refresh(row)
    return _to_response(row)


@router.post(
    "/{integration_id}/test",
    response_model=IntegrationTestResponse,
    dependencies=[require_permission(Permission.INTEGRATIONS_WRITE)],
)
def test_integration(
    integration_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: IntegrationTestRequest,
) -> IntegrationTestResponse:
    row = session.exec(
        select(Integration).where(
            Integration.id == integration_id,
            Integration.tenant_id == ctx.tenant.id,
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Integration not found")

    rendered = render_payload_template(
        row.payload_template or {"event": "dispatch.test", "data": payload.sample_context},
        {"data": payload.sample_context, "event": "dispatch.test"},
    )
    res = invoke_integration(
        row,
        payload=rendered if isinstance(rendered, dict) else {"payload": rendered},
        idempotency_key=f"test-{uuid.uuid4().hex[:10]}",
        correlation_id=ctx.correlation_id,
    )
    row.last_tested_at = utcnow()
    row.last_test_status = "passed" if res.success else "failed"
    session.add(row)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="integration.tested",
        resource_type="integration",
        resource_id=str(row.id),
        correlation_id=ctx.correlation_id,
        details={"success": res.success, "status_code": res.status_code},
    )
    session.commit()
    return IntegrationTestResponse(
        success=res.success,
        status_code=res.status_code,
        provider_mode=res.provider_mode,
        error_message=res.error_message,
        response_body=res.response_body,
    )
