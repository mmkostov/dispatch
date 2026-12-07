import re
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field
from sqlmodel import col, select

from app.core.config import settings
from app.core.deps import CurrentUser, SessionDep
from app.core.rbac import Role
from app.core.security import create_access_token, get_password_hash, verify_password
from app.db.models import Membership, Tenant, User
from app.modules.audit.router import record_audit_event

router = APIRouter(prefix="/auth", tags=["identity"])


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=255)
    organisation_name: str = Field(default="My Organisation", min_length=2, max_length=255)


class TenantMembershipSummary(BaseModel):
    tenant_id: uuid.UUID
    tenant_name: str
    tenant_slug: str
    role: str


class MeResponse(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    is_superuser: bool
    provider_mode: str
    allow_local_auth: bool
    entra_enabled: bool
    memberships: list[TenantMembershipSummary]


@router.post("/login", response_model=TokenResponse)
def login(
    session: SessionDep,
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
) -> TokenResponse:
    if not settings.ALLOW_LOCAL_AUTH:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Local password login is disabled; sign in with Microsoft Entra ID.",
        )

    user = session.exec(
        select(User).where(User.email == form_data.username.lower().strip())
    ).first()
    if not user or not user.hashed_password or not verify_password(
        form_data.password, user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive",
        )
    token = create_access_token(subject=str(user.id))
    return TokenResponse(access_token=token)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(session: SessionDep, payload: RegisterRequest) -> TokenResponse:
    if not settings.ALLOW_LOCAL_AUTH:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-registration is disabled in production.",
        )

    email = payload.email.lower().strip()
    existing = session.exec(select(User).where(User.email == email)).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        hashed_password=get_password_hash(payload.password),
        is_active=True,
    )
    session.add(user)
    session.flush()

    base_slug = re.sub(r"[^a-z0-9]+", "-", payload.organisation_name.lower()).strip("-") or "org"
    slug = f"{base_slug}-{str(uuid.uuid4())[:6]}"
    tenant = Tenant(name=payload.organisation_name.strip(), slug=slug)
    session.add(tenant)
    session.flush()

    membership = Membership(
        tenant_id=tenant.id,
        user_id=user.id,
        role=Role.ADMINISTRATOR.value,
    )
    session.add(membership)
    record_audit_event(
        session,
        tenant_id=tenant.id,
        actor_user_id=user.id,
        actor_email=user.email,
        action="tenant.created",
        resource_type="tenant",
        resource_id=str(tenant.id),
        details={"organisation_name": tenant.name},
    )
    session.commit()
    return TokenResponse(access_token=create_access_token(subject=str(user.id)))


@router.get("/me", response_model=MeResponse)
def get_me(session: SessionDep, user: CurrentUser) -> MeResponse:
    rows = session.exec(
        select(Membership, Tenant)
        .join(Tenant, col(Membership.tenant_id) == col(Tenant.id))
        .where(
            Membership.user_id == user.id,
            Membership.is_active == True,  # noqa: E712
            Tenant.is_active == True,  # noqa: E712
        )
    ).all()
    memberships = [
        TenantMembershipSummary(
            tenant_id=tenant.id,
            tenant_name=tenant.name,
            tenant_slug=tenant.slug,
            role=membership.role,
        )
        for membership, tenant in rows
    ]
    return MeResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        is_superuser=user.is_superuser,
        provider_mode=settings.DISPATCH_PROVIDER_MODE,
        allow_local_auth=settings.ALLOW_LOCAL_AUTH,
        entra_enabled=bool(settings.ENTRA_TENANT_ID and settings.ENTRA_CLIENT_ID),
        memberships=memberships,
    )
