import ipaddress
import re
import socket
import time
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlparse

import httpx
import jwt
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
from pwdlib.hashers.bcrypt import BcryptHasher

from app.core.config import settings

password_hash = PasswordHash((Argon2Hasher(), BcryptHasher()))
ALGORITHM = "HS256"

# PII redaction patterns for structured logging & optional LLM scrubbing
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_IBAN_RE = re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b")
_CARD_RE = re.compile(r"\b(?:\d[ -]*?){13,19}\b")
_SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
_BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE)

_jwks_cache: dict[str, tuple[float, dict[str, Any]]] = {}


def verify_password(plain_password: str, hashed_password: str) -> bool:
    verified, _ = password_hash.verify_and_update(plain_password, hashed_password)
    return verified


def get_password_hash(password: str) -> str:
    return password_hash.hash(password)


def create_access_token(
    subject: str,
    expires_delta: timedelta | None = None,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    expire = datetime.now(UTC) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload: dict[str, Any] = {
        "sub": subject,
        "exp": expire,
        "iat": datetime.now(UTC),
        "iss": "dispatch-local",
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_local_token(token: str) -> dict[str, Any]:
    return jwt.decode(
        token,
        settings.SECRET_KEY,
        algorithms=[ALGORITHM],
        issuer="dispatch-local",
    )


def _fetch_entra_jwks(tenant_id: str) -> dict[str, Any]:
    cached = _jwks_cache.get(tenant_id)
    now = time.time()
    if cached and now - cached[0] < 3600:
        return cached[1]
    url = f"https://login.microsoftonline.com/{tenant_id}/discovery/v2.0/keys"
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(url)
        resp.raise_for_status()
        jwks = resp.json()
    _jwks_cache[tenant_id] = (now, jwks)
    return jwks


def decode_entra_id_token(token: str) -> dict[str, Any]:
    """Validate a Microsoft Entra ID OIDC/JWT access or ID token using JWKS."""
    if not settings.ENTRA_TENANT_ID or not settings.ENTRA_CLIENT_ID:
        raise ValueError("Entra ID OIDC is not configured")

    unverified_header = jwt.get_unverified_header(token)
    kid = unverified_header.get("kid")
    jwks = _fetch_entra_jwks(settings.ENTRA_TENANT_ID)
    key_data = next((k for k in jwks.get("keys", []) if k.get("kid") == kid), None)
    if not key_data:
        raise ValueError("Matching Entra ID signing key not found")

    public_key = jwt.algorithms.RSAAlgorithm.from_jwk(key_data)
    audience = settings.ENTRA_AUDIENCE or settings.ENTRA_CLIENT_ID
    issuer = f"https://login.microsoftonline.com/{settings.ENTRA_TENANT_ID}/v2.0"
    return jwt.decode(
        token,
        key=public_key,  # type: ignore[arg-type]
        algorithms=["RS256"],
        audience=audience,
        issuer=issuer,
    )


def redact_pii(text: str) -> str:
    """Redact common PII and credential patterns before logging."""
    redacted = _BEARER_RE.sub(r"\1[REDACTED]", text)
    redacted = _EMAIL_RE.sub("[REDACTED_EMAIL]", redacted)
    redacted = _IBAN_RE.sub("[REDACTED_IBAN]", redacted)
    redacted = _SSN_RE.sub("[REDACTED_SSN]", redacted)
    redacted = _CARD_RE.sub("[REDACTED_NUMBER]", redacted)
    return redacted


def validate_egress_url(url: str) -> str:
    """Validate external integration URLs to prevent SSRF attacks."""
    parsed = urlparse(url)
    if parsed.scheme not in {"https", "http"}:
        raise ValueError("External URL must use http or https scheme")
    if settings.ENVIRONMENT == "production" and parsed.scheme != "https":
        raise ValueError("External URL must use https in production")
    hostname = (parsed.hostname or "").lower()
    if not hostname:
        raise ValueError("External URL must include a valid hostname")

    # Block cloud metadata endpoints unconditionally
    if hostname in {"169.254.169.254", "metadata.google.internal"}:
        raise ValueError("Access to cloud metadata endpoints is forbidden")

    allowlist = settings.allowed_egress_hosts
    if allowlist and hostname not in allowlist:
        raise ValueError(f"Host '{hostname}' is not in the configured egress allowlist")

    if not settings.ALLOW_PRIVATE_EGRESS_URLS:
        if hostname in {"localhost", "127.0.0.1", "::1", "0.0.0.0"}:
            raise ValueError("Private/loopback hosts are not permitted")
        try:
            infos = socket.getaddrinfo(hostname, parsed.port or 443, proto=socket.IPPROTO_TCP)
            for info in infos:
                ip = ipaddress.ip_address(info[4][0])
                if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                    raise ValueError(f"Resolved IP {ip} is not permitted for external egress")
        except socket.gaierror:
            # Allow DNS resolution failure to be handled by caller or reject if strict
            pass
    return url
