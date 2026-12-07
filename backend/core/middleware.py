"""Middleware for Request IDs, latency tracking, structured request logging, and rate limiting."""

import time
import uuid
from typing import Optional

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from backend.core.config import settings
from backend.core.errors import RateLimitExceededError
from backend.core.logging import get_logger
from backend.core.rate_limit import RateLimiter, build_rate_limiter

logger = get_logger("middleware")


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Assigns X-Request-ID, tracks process latency, and logs HTTP requests."""

    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or f"req-{uuid.uuid4().hex[:12]}"
        request.state.request_id = request_id

        start_time = time.perf_counter()
        try:
            response: Response = await call_next(request)
        except Exception:
            latency_ms = (time.perf_counter() - start_time) * 1000
            logger.error(
                "[%s] %s %s ERROR (%.2f ms)",
                request_id,
                request.method,
                request.url.path,
                latency_ms,
            )
            raise

        process_time_ms = (time.perf_counter() - start_time) * 1000
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Process-Time"] = f"{process_time_ms:.2f}ms"

        # Record Prometheus metrics (normalizing parameterized UUID paths)
        try:
            from backend.core.metrics import HTTP_REQUEST_DURATION_SECONDS, HTTP_REQUESTS_TOTAL

            path_label = request.url.path
            if path_label.startswith("/api/v1/tenders/"):
                path_label = "/api/v1/tenders/{id}"
            elif path_label.startswith("/api/v1/buyers/"):
                path_label = "/api/v1/buyers/{id}"
            elif path_label.startswith("/api/v1/investigations/"):
                path_label = "/api/v1/investigations/{id}"

            HTTP_REQUESTS_TOTAL.labels(
                method=request.method,
                endpoint=path_label,
                status=str(response.status_code),
            ).inc()
            HTTP_REQUEST_DURATION_SECONDS.labels(
                method=request.method,
                endpoint=path_label,
            ).observe(process_time_ms / 1000.0)
        except Exception:
            pass

        # Structured request logging
        logger.info(
            "[%s] %s %s -> %d (%.2f ms)",
            request_id,
            request.method,
            request.url.path,
            response.status_code,
            process_time_ms,
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": process_time_ms,
            },
        )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Per-client-IP request limit. Storage is in-memory or Redis (see backend.core.rate_limit)."""

    EXEMPT_PREFIXES = ("/docs", "/openapi", "/redoc")

    def __init__(
        self,
        app,
        requests_per_minute: int = 300,
        enabled: bool = True,
        limiter: Optional[RateLimiter] = None,
    ):
        super().__init__(app)
        self.requests_per_minute = requests_per_minute
        self.enabled = enabled
        self.limiter = limiter or build_rate_limiter(requests_per_minute, settings.REDIS_URL)

    async def dispatch(self, request: Request, call_next):
        if not self.enabled or not settings.RATE_LIMIT_ENABLED:
            return await call_next(request)

        path = request.url.path
        if path.endswith("/health") or path.endswith("/ready") or path.startswith(self.EXEMPT_PREFIXES):
            return await call_next(request)

        client_ip = request.client.host if request.client else "127.0.0.1"
        allowed, remaining = self.limiter.hit(client_ip)
        if not allowed:
            logger.warning("Rate limit exceeded for IP %s", client_ip)
            raise RateLimitExceededError()

        response: Response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(self.limiter.limit)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return response


# Backwards-compatible name used by earlier phases.
InMemoryRateLimitMiddleware = RateLimitMiddleware


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Enforces OWASP recommended security headers on all HTTP responses."""

    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)

        # Prevent MIME type sniffing
        response.headers["X-Content-Type-Options"] = "nosniff"

        # Prevent clickjacking / framing
        response.headers["X-Frame-Options"] = "DENY"

        # Legacy XSS protection for older user agents
        response.headers["X-XSS-Protection"] = "1; mode=block"

        # Strict Transport Security (HSTS)
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

        # Strict referrer policy
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"

        # Restrict hardware API access
        response.headers["Permissions-Policy"] = "geolocation=(), camera=(), microphone=()"

        # Content Security Policy (relaxed slightly for OpenAPI Swagger UI assets)
        if not request.url.path.startswith(("/docs", "/redoc", "/openapi.json")):
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; "
                "script-src 'self' 'unsafe-inline'; "
                "style-src 'self' 'unsafe-inline'; "
                "img-src 'self' data: https:; "
                "font-src 'self' data:; "
                "connect-src 'self' http://localhost:* http://127.0.0.1:*; "
                "frame-ancestors 'none';"
            )

        return response
