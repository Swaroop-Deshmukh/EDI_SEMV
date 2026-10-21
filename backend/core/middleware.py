"""Middleware for Request IDs, latency tracking, structured request logging, and rate limiting."""

import time
import uuid
from collections import defaultdict
from typing import Dict, List
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from backend.core.config import settings
from backend.core.errors import RateLimitExceededError
from backend.core.logging import get_logger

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

        # Structured request logging
        logger.info(
            "[%s] %s %s -> %d (%.2f ms)",
            request_id,
            request.method,
            request.url.path,
            response.status_code,
            process_time_ms,
        )
        return response


class InMemoryRateLimitMiddleware(BaseHTTPMiddleware):
    """Sliding-window IP rate limiter."""

    def __init__(self, app, requests_per_minute: int = 300, enabled: bool = True):
        super().__init__(app)
        self.requests_per_minute = requests_per_minute
        self.enabled = enabled
        self.window_seconds = 60
        self.ip_history: Dict[str, List[float]] = defaultdict(list)

    async def dispatch(self, request: Request, call_next):
        if not self.enabled:
            return await call_next(request)

        # Skip rate limiting for health/ready endpoints
        path = request.url.path
        if path.endswith("/health") or path.endswith("/ready") or path.startswith("/docs") or path.startswith("/openapi"):
            return await call_next(request)

        client_ip = request.client.host if request.client else "127.0.0.1"
        now = time.time()
        cutoff = now - self.window_seconds

        # Clean old timestamps
        history = [ts for ts in self.ip_history[client_ip] if ts > cutoff]
        self.ip_history[client_ip] = history

        remaining = max(0, self.requests_per_minute - len(history))

        if len(history) >= self.requests_per_minute:
            logger.warning("Rate limit exceeded for IP %s", client_ip)
            raise RateLimitExceededError()

        self.ip_history[client_ip].append(now)

        response: Response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(self.requests_per_minute)
        response.headers["X-RateLimit-Remaining"] = str(remaining - 1 if remaining > 0 else 0)
        return response
