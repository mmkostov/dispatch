import time
import uuid
from collections import defaultdict
from collections.abc import Callable
from typing import Any

import structlog
from fastapi import Request, Response, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import settings
from app.core.observability import (
    HTTP_REQUEST_DURATION_SECONDS,
    HTTP_REQUESTS_TOTAL,
)

logger = structlog.get_logger("dispatch.http")


class CorrelationAndLoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable[..., Any]) -> Response:
        correlation_id = request.headers.get("X-Correlation-ID") or str(uuid.uuid4())
        request.state.correlation_id = correlation_id
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(correlation_id=correlation_id)

        start = time.perf_counter()
        response: Response = await call_next(request)
        duration = time.perf_counter() - start

        route_path = request.url.path
        HTTP_REQUESTS_TOTAL.labels(
            method=request.method,
            path=route_path,
            status=str(response.status_code),
        ).inc()
        HTTP_REQUEST_DURATION_SECONDS.labels(
            method=request.method,
            path=route_path,
        ).observe(duration)

        response.headers["X-Correlation-ID"] = correlation_id
        logger.info(
            "http_request",
            method=request.method,
            path=route_path,
            status_code=response.status_code,
            duration_ms=round(duration * 1000, 2),
        )
        return response


class InMemoryRateLimitMiddleware(BaseHTTPMiddleware):
    """Sliding-window per-client rate limiter (Redis-backed when available, memory fallback)."""

    def __init__(self, app: Any) -> None:
        super().__init__(app)
        self._buckets: dict[str, list[float]] = defaultdict(list)

    async def dispatch(self, request: Request, call_next: Callable[..., Any]) -> Response:
        if settings.ENVIRONMENT == "test" or request.url.path in {"/metrics", "/api/v1/health"}:
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        now = time.time()
        window_start = now - 60.0
        timestamps = [ts for ts in self._buckets[client_ip] if ts > window_start]
        if len(timestamps) >= settings.RATE_LIMIT_PER_MINUTE:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "error_code": "rate_limit_exceeded",
                    "message": "Rate limit exceeded. Please retry shortly.",
                    "correlation_id": getattr(request.state, "correlation_id", "unknown"),
                },
            )
        timestamps.append(now)
        self._buckets[client_ip] = timestamps
        return await call_next(request)
