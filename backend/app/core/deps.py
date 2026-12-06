import uuid
from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlmodel import Session, select

from app.core.config import settings
from app.core.database import get_session, set_tenant_rls_context
from app.core.rbac import Permission, Role, role_has_permission
from app.core.security import decode_entra_id_token, decode_local_token
from app.db.models import Membership, Tenant, User

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login",
    auto_error=False,
)

SessionDep = Annotated[Session, Depends(get_session)]


@dataclass(frozen=True)
class TenantContext:
    user: User
    tenant: Tenant
    membership: Membership
    role: Role
    correlation_id: str


def get_current_user(
    session: SessionDep,
    token: Annotated[str | None, Depends(oauth2_scheme)],
) -> User:
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided",
        )

    payload: dict[str, object] | None = None
    # Try Entra ID OIDC first if configured
    if settings.ENTRA_TENANT_ID and settings.ENTRA_CLIENT_ID:
        try:
            payload = decode_entra_id_token(token)
        except Exception:
            payload = None

    # Fallback to local JWT only if explicitly allowed
    if payload is None and settings.ALLOW_LOCAL_AUTH:
        try:
            payload = decode_local_token(token)
        except jwt.PyJWTError:
            payload = None

    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
        )

    sub = str(payload.get("sub", ""))
    user: User | None = None
    try:
        user_uuid = uuid.UUID(sub)
        user = session.get(User, user_uuid)
    except ValueError:
        # Entra OID lookup or email lookup
        oid = str(payload.get("oid", sub))
        user = session.exec(select(User).where(User.entra_oid == oid)).first()
        if not user and payload.get("preferred_username"):
            email = str(payload["preferred_username"]).lower()
            user = session.exec(select(User).where(User.email == email)).first()

    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_tenant_context(
    request: Request,
    session: SessionDep,
    user: CurrentUser,
    x_tenant_id: Annotated[str | None, Header(alias="X-Tenant-ID")] = None,
) -> TenantContext:
    """Resolve and strictly authorise the active tenant from verified user memberships."""
    memberships = list(
        session.exec(
            select(Membership).where(
                Membership.user_id == user.id,
                Membership.is_active == True,  # noqa: E712
            )
        ).all()
    )
    if not memberships:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not belong to any active organisation",
        )

    selected_membership: Membership | None = None
    if x_tenant_id:
        try:
            requested_tid = uuid.UUID(x_tenant_id)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid X-Tenant-ID header format",
            )
        selected_membership = next(
            (m for m in memberships if m.tenant_id == requested_tid), None
        )
        if not selected_membership:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access to requested organisation is forbidden",
            )
    else:
        selected_membership = memberships[0]

    tenant = session.get(Tenant, selected_membership.tenant_id)
    if not tenant or not tenant.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Organisation is inactive or not found",
        )

    set_tenant_rls_context(session, tenant.id)
    correlation_id = getattr(request.state, "correlation_id", str(uuid.uuid4()))

    return TenantContext(
        user=user,
        tenant=tenant,
        membership=selected_membership,
        role=Role(selected_membership.role),
        correlation_id=correlation_id,
    )


ActiveTenantContext = Annotated[TenantContext, Depends(get_tenant_context)]


def require_permission(permission: Permission):
    def _checker(ctx: ActiveTenantContext) -> TenantContext:
        if ctx.user.is_superuser or role_has_permission(ctx.role, permission):
            return ctx
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Missing required permission: {permission.value}",
        )

    return Depends(_checker)
