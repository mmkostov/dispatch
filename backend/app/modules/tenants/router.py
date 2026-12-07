import re
import uuid
from datetime import datetime

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlmodel import col, select

from app.core.deps import (
    ActiveTenantContext,
    CurrentUser,
    SessionDep,
    require_permission,
)
from app.core.rbac import Permission, Role
from app.core.security import get_password_hash
from app.db.models import Membership, Tenant, User, utcnow
from app.modules.audit.router import record_audit_event

router = APIRouter(prefix="/tenants", tags=["tenants"])


class TenantCreate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    slug: str | None = Field(default=None, max_length=120)
    retention_days: int = Field(default=365, ge=7, le=3650)


class TenantUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    retention_days: int | None = Field(default=None, ge=7, le=3650)


class TenantResponse(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    retention_days: int
    is_active: bool
    created_at: datetime


class MemberInvite(BaseModel):
    email: EmailStr
    full_name: str = Field(default="", max_length=255)
    role: Role = Role.OPERATOR
    password: str | None = Field(default=None, min_length=8, max_length=128)


class MemberRoleUpdate(BaseModel):
    role: Role


class MemberResponse(BaseModel):
    membership_id: uuid.UUID
    user_id: uuid.UUID
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime


@router.get("", response_model=list[TenantResponse])
def list_my_tenants(session: SessionDep, user: CurrentUser) -> list[TenantResponse]:
    tenants = session.exec(
        select(Tenant)
        .join(Membership, col(Membership.tenant_id) == col(Tenant.id))
        .where(
            Membership.user_id == user.id,
            Membership.is_active == True,  # noqa: E712
            Tenant.is_active == True,  # noqa: E712
        )
    ).all()
    return [TenantResponse.model_validate(t, from_attributes=True) for t in tenants]


@router.post("", response_model=TenantResponse, status_code=status.HTTP_201_CREATED)
def create_tenant(
    session: SessionDep,
    user: CurrentUser,
    payload: TenantCreate,
) -> TenantResponse:
    slug = (
        re.sub(r"[^a-z0-9]+", "-", (payload.slug or payload.name).lower()).strip("-")
        or f"org-{str(uuid.uuid4())[:6]}"
    )
    if session.exec(select(Tenant).where(Tenant.slug == slug)).first():
        slug = f"{slug}-{str(uuid.uuid4())[:6]}"

    tenant = Tenant(
        name=payload.name.strip(),
        slug=slug,
        retention_days=payload.retention_days,
    )
    session.add(tenant)
    session.flush()

    session.add(
        Membership(
            tenant_id=tenant.id,
            user_id=user.id,
            role=Role.ADMINISTRATOR.value,
        )
    )
    record_audit_event(
        session,
        tenant_id=tenant.id,
        actor_user_id=user.id,
        actor_email=user.email,
        action="tenant.created",
        resource_type="tenant",
        resource_id=str(tenant.id),
        details={"name": tenant.name, "slug": tenant.slug},
    )
    session.commit()
    session.refresh(tenant)
    return TenantResponse.model_validate(tenant, from_attributes=True)


@router.get("/current", response_model=TenantResponse)
def get_current_tenant(ctx: ActiveTenantContext) -> TenantResponse:
    return TenantResponse.model_validate(ctx.tenant, from_attributes=True)


@router.patch(
    "/current",
    response_model=TenantResponse,
    dependencies=[require_permission(Permission.TENANT_MANAGE)],
)
def update_current_tenant(
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: TenantUpdate,
) -> TenantResponse:
    tenant = session.get(Tenant, ctx.tenant.id)
    assert tenant is not None
    if payload.name is not None:
        tenant.name = payload.name.strip()
    if payload.retention_days is not None:
        tenant.retention_days = payload.retention_days
    tenant.updated_at = utcnow()
    session.add(tenant)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="tenant.updated",
        resource_type="tenant",
        resource_id=str(tenant.id),
        correlation_id=ctx.correlation_id,
        details=payload.model_dump(exclude_none=True),
    )
    session.commit()
    session.refresh(tenant)
    return TenantResponse.model_validate(tenant, from_attributes=True)


@router.get(
    "/current/members",
    response_model=list[MemberResponse],
    dependencies=[require_permission(Permission.TENANT_MANAGE)],
)
def list_members(session: SessionDep, ctx: ActiveTenantContext) -> list[MemberResponse]:
    rows = session.exec(
        select(Membership, User)
        .join(User, col(Membership.user_id) == col(User.id))
        .where(Membership.tenant_id == ctx.tenant.id)
    ).all()
    return [
        MemberResponse(
            membership_id=m.id,
            user_id=u.id,
            email=u.email,
            full_name=u.full_name,
            role=m.role,
            is_active=m.is_active,
            created_at=m.created_at,
        )
        for m, u in rows
    ]


@router.post(
    "/current/members",
    response_model=MemberResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[require_permission(Permission.MEMBERS_MANAGE)],
)
def add_member(
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: MemberInvite,
) -> MemberResponse:
    email = payload.email.lower().strip()
    user = session.exec(select(User).where(User.email == email)).first()
    if not user:
        user = User(
            email=email,
            full_name=payload.full_name.strip() or email.split("@")[0],
            hashed_password=get_password_hash(payload.password or str(uuid.uuid4())),
            is_active=True,
        )
        session.add(user)
        session.flush()

    existing = session.exec(
        select(Membership).where(
            Membership.tenant_id == ctx.tenant.id,
            Membership.user_id == user.id,
        )
    ).first()
    if existing:
        existing.role = payload.role.value
        existing.is_active = True
        membership = existing
    else:
        membership = Membership(
            tenant_id=ctx.tenant.id,
            user_id=user.id,
            role=payload.role.value,
        )
    session.add(membership)
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="member.added",
        resource_type="membership",
        resource_id=str(membership.id),
        correlation_id=ctx.correlation_id,
        details={"member_email": user.email, "role": payload.role.value},
    )
    session.commit()
    session.refresh(membership)
    return MemberResponse(
        membership_id=membership.id,
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=membership.role,
        is_active=membership.is_active,
        created_at=membership.created_at,
    )


@router.patch(
    "/current/members/{membership_id}",
    response_model=MemberResponse,
    dependencies=[require_permission(Permission.MEMBERS_MANAGE)],
)
def update_member_role(
    membership_id: uuid.UUID,
    session: SessionDep,
    ctx: ActiveTenantContext,
    payload: MemberRoleUpdate,
) -> MemberResponse:
    membership = session.exec(
        select(Membership).where(
            Membership.id == membership_id,
            Membership.tenant_id == ctx.tenant.id,
        )
    ).first()
    if not membership:
        raise HTTPException(status_code=404, detail="Membership not found")
    membership.role = payload.role.value
    session.add(membership)
    user = session.get(User, membership.user_id)
    assert user is not None
    record_audit_event(
        session,
        tenant_id=ctx.tenant.id,
        actor_user_id=ctx.user.id,
        actor_email=ctx.user.email,
        action="member.role_updated",
        resource_type="membership",
        resource_id=str(membership.id),
        correlation_id=ctx.correlation_id,
        details={"member_email": user.email, "role": payload.role.value},
    )
    session.commit()
    session.refresh(membership)
    return MemberResponse(
        membership_id=membership.id,
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=membership.role,
        is_active=membership.is_active,
        created_at=membership.created_at,
    )
