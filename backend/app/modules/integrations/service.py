import time
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import settings
from app.core.observability import INTEGRATION_ERRORS_TOTAL
from app.core.security import validate_egress_url
from app.db.models import Integration
from app.infrastructure.providers.secrets import get_secret_provider

# Simple per-integration circuit breaker state
_circuit_failures: dict[str, tuple[int, float]] = {}
CIRCUIT_FAILURE_THRESHOLD = 5
CIRCUIT_RESET_SECONDS = 60.0


@dataclass
class IntegrationCallResult:
    success: bool
    status_code: int | None
    response_body: Any
    uncertain_completion: bool = False
    error_message: str | None = None
    provider_mode: str = "live"


def render_payload_template(template: Any, context: dict[str, Any]) -> Any:
    """Recursively render {{field.path}} placeholders from workflow/document context."""
    if isinstance(template, str):
        if template.startswith("{{") and template.endswith("}}") and template.count("{{") == 1:
            path = template[2:-2].strip()
            val = _lookup_path(context, path)
            return val if val is not None else ""
        result = template
        while "{{" in result and "}}" in result:
            start = result.index("{{")
            end = result.index("}}", start)
            path = result[start + 2 : end].strip()
            val = _lookup_path(context, path)
            result = result[:start] + ("" if val is None else str(val)) + result[end + 2 :]
        return result
    if isinstance(template, dict):
        return {k: render_payload_template(v, context) for k, v in template.items()}
    if isinstance(template, list):
        return [render_payload_template(item, context) for item in template]
    return template


def _lookup_path(data: dict[str, Any], path: str) -> Any:
    curr: Any = data
    for part in path.split("."):
        if isinstance(curr, dict) and part in curr:
            curr = curr[part]
        else:
            return None
    return curr


def _is_circuit_open(integration_id: str) -> bool:
    entry = _circuit_failures.get(integration_id)
    if not entry:
        return False
    count, last_ts = entry
    if time.time() - last_ts > CIRCUIT_RESET_SECONDS:
        _circuit_failures.pop(integration_id, None)
        return False
    return count >= CIRCUIT_FAILURE_THRESHOLD


def _record_circuit_failure(integration_id: str) -> None:
    count, _ = _circuit_failures.get(integration_id, (0, 0.0))
    _circuit_failures[integration_id] = (count + 1, time.time())


def _record_circuit_success(integration_id: str) -> None:
    _circuit_failures.pop(integration_id, None)


def invoke_integration(
    integration: Integration,
    *,
    payload: dict[str, Any],
    idempotency_key: str | None = None,
    correlation_id: str = "",
) -> IntegrationCallResult:
    """
    Execute an outbound connector call (Power Automate, REST, Webhook, Teams, Outlook, SharePoint)
    with egress allowlist enforcement, secret injection, circuit breaker, and timeout handling.
    """
    int_key = str(integration.id)
    if _is_circuit_open(int_key):
        INTEGRATION_ERRORS_TOTAL.labels(connector_type=integration.connector_type).inc()
        return IntegrationCallResult(
            success=False,
            status_code=None,
            response_body=None,
            error_message="Circuit breaker is open for this integration due to repeated failures.",
        )

    try:
        validated_url = validate_egress_url(integration.endpoint_url)
    except ValueError as exc:
        INTEGRATION_ERRORS_TOTAL.labels(connector_type=integration.connector_type).inc()
        return IntegrationCallResult(
            success=False,
            status_code=None,
            response_body=None,
            error_message=f"Egress URL rejected: {exc}",
        )

    headers: dict[str, str] = {
        "Content-Type": "application/json",
        "User-Agent": "Dispatch-Workflow-Engine/1.0",
        "X-Dispatch-Connector": integration.connector_type,
    }
    if correlation_id:
        headers["X-Correlation-ID"] = correlation_id
    if idempotency_key and integration.supports_idempotency:
        headers["Idempotency-Key"] = idempotency_key
    for k, v in (integration.headers_template or {}).items():
        headers[str(k)] = str(v)

    # Inject authentication secret server-side only (never exposed to UI or LLM)
    if integration.secret_ref and integration.auth_type != "none":
        secret_val = get_secret_provider().get_secret(integration.secret_ref)
        if secret_val:
            if integration.auth_type == "api_key":
                headers["X-API-Key"] = secret_val
            elif integration.auth_type in {"bearer", "oauth2"}:
                headers["Authorization"] = f"Bearer {secret_val}"
            elif integration.auth_type == "webhook_signature":
                headers["X-Dispatch-Signature"] = secret_val

    # Clearly labelled fixture simulation for placeholder example URLs in fixture mode
    if settings.DISPATCH_PROVIDER_MODE == "fixture" and (
        "example.invalid" in validated_url or "powerautomate.local" in validated_url
    ):
        return IntegrationCallResult(
            success=True,
            status_code=202,
            response_body={
                "status": "accepted_in_fixture_mode",
                "connector_type": integration.connector_type,
                "echo_payload": payload,
                "notice": "Simulated delivery because DISPATCH_PROVIDER_MODE=fixture and endpoint uses a local placeholder host.",
            },
            provider_mode="fixture",
        )

    try:
        with httpx.Client(timeout=float(integration.timeout_seconds)) as client:
            resp = client.request(
                method=integration.http_method.upper(),
                url=validated_url,
                headers=headers,
                json=payload,
            )
        if 200 <= resp.status_code < 300:
            _record_circuit_success(int_key)
            try:
                body: Any = resp.json()
            except Exception:
                body = {"text": resp.text[:1000]}
            return IntegrationCallResult(
                success=True,
                status_code=resp.status_code,
                response_body=body,
                provider_mode="live",
            )
        _record_circuit_failure(int_key)
        INTEGRATION_ERRORS_TOTAL.labels(connector_type=integration.connector_type).inc()
        return IntegrationCallResult(
            success=False,
            status_code=resp.status_code,
            response_body={"text": resp.text[:1000]},
            error_message=f"External endpoint returned HTTP {resp.status_code}",
            provider_mode="live",
        )
    except httpx.TimeoutException as exc:
        _record_circuit_failure(int_key)
        INTEGRATION_ERRORS_TOTAL.labels(connector_type=integration.connector_type).inc()
        return IntegrationCallResult(
            success=False,
            status_code=None,
            response_body=None,
            uncertain_completion=not integration.supports_idempotency,
            error_message=f"Request timed out after {integration.timeout_seconds}s: {exc}",
            provider_mode="live",
        )
    except Exception as exc:
        _record_circuit_failure(int_key)
        INTEGRATION_ERRORS_TOTAL.labels(connector_type=integration.connector_type).inc()
        return IntegrationCallResult(
            success=False,
            status_code=None,
            response_body=None,
            error_message=f"Outbound request failed: {exc}",
            provider_mode="live",
        )
