import logging
import sys
from collections.abc import MutableMapping
from typing import Any

import structlog
from opentelemetry import trace
from opentelemetry.sdk.resources import SERVICE_NAME, Resource
from opentelemetry.sdk.trace import TracerProvider
from prometheus_client import Counter, Gauge, Histogram

from app.core.config import settings
from app.core.security import redact_pii

# Prometheus metrics
HTTP_REQUESTS_TOTAL = Counter(
    "dispatch_http_requests_total",
    "Total HTTP requests",
    ["method", "path", "status"],
)
HTTP_REQUEST_DURATION_SECONDS = Histogram(
    "dispatch_http_request_duration_seconds",
    "HTTP request latency in seconds",
    ["method", "path"],
)
DOCUMENTS_PROCESSED_TOTAL = Counter(
    "dispatch_documents_processed_total",
    "Total documents processed",
    ["tenant_id", "status", "provider_mode"],
)
DOCUMENT_PROCESSING_DURATION_SECONDS = Histogram(
    "dispatch_document_processing_duration_seconds",
    "Document processing duration in seconds",
    ["provider_mode"],
)
LLM_TOKENS_TOTAL = Counter(
    "dispatch_llm_tokens_total",
    "Total LLM tokens consumed",
    ["provider_mode", "direction"],
)
WORKFLOW_EXECUTIONS_TOTAL = Counter(
    "dispatch_workflow_executions_total",
    "Total workflow executions by terminal state",
    ["status"],
)
INTEGRATION_ERRORS_TOTAL = Counter(
    "dispatch_integration_errors_total",
    "Total outbound integration call errors",
    ["connector_type"],
)
PENDING_APPROVALS_GAUGE = Gauge(
    "dispatch_pending_approvals",
    "Current number of pending human approvals",
)


def _scrub_pii_processor(
    _logger: Any, _method_name: str, event_dict: MutableMapping[str, Any]
) -> MutableMapping[str, Any]:
    for key, val in list(event_dict.items()):
        if key.lower() in {"password", "secret", "token", "authorization", "api_key"}:
            event_dict[key] = "[REDACTED]"
        elif isinstance(val, str):
            event_dict[key] = redact_pii(val)
    return event_dict


def configure_observability(service_name: str = "dispatch-api") -> None:
    """Configure structured JSON logging and OpenTelemetry tracing."""
    logging.basicConfig(
        format="%(message)s",
        stream=sys.stdout,
        level=logging.INFO,
    )
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso", utc=True),
            _scrub_pii_processor,
            structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
        cache_logger_on_first_use=True,
    )

    resource = Resource.create({SERVICE_NAME: service_name})
    provider = TracerProvider(resource=resource)
    trace.set_tracer_provider(provider)

    if settings.APPLICATIONINSIGHTS_CONNECTION_STRING:
        try:
            from azure.identity import DefaultAzureCredential
            from azure.monitor.opentelemetry import configure_azure_monitor

            configure_azure_monitor(
                connection_string=settings.APPLICATIONINSIGHTS_CONNECTION_STRING,
                credential=DefaultAzureCredential(),
                resource=resource,
            )
        except Exception as exc:
            structlog.get_logger().warning(
                "azure_monitor_init_skipped", reason=str(exc)
            )


def get_tracer(name: str = "dispatch") -> trace.Tracer:
    return trace.get_tracer(name)
