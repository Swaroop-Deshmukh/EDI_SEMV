"""Rate-limit storage backends.

InMemoryRateLimiter keeps a per-process sliding window: fine for one worker, but each
worker or replica counts separately. RedisRateLimiter shares one fixed window per client
across every worker and container. Choose with settings.REDIS_URL (see build_rate_limiter).
"""

import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional, Protocol, Tuple

from backend.core.logging import get_logger

logger = get_logger("rate_limit")


class RateLimiter(Protocol):
    limit: int

    def hit(self, key: str) -> Tuple[bool, int]:
        """Record one request for key. Returns (allowed, remaining_in_window)."""
        ...


class InMemoryRateLimiter:
    """Sliding-window limiter held in this process's memory."""

    backend_name = "memory"

    def __init__(self, limit: int, window_seconds: int = 60):
        self.limit = limit
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key: str) -> Tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            hits = self._hits[key]
            while hits and hits[0] <= cutoff:
                hits.popleft()
            if len(hits) >= self.limit:
                return False, 0
            hits.append(now)
            return True, self.limit - len(hits)


class RedisRateLimiter:
    """Fixed-window limiter in Redis, shared by all workers and replicas.

    If Redis is unreachable the request is checked against an in-memory fallback, so an
    outage degrades to per-process limiting instead of rejecting or admitting everything.
    """

    backend_name = "redis"

    def __init__(self, client, limit: int, window_seconds: int = 60, prefix: str = "ratelimit"):
        self.client = client
        self.limit = limit
        self.window_seconds = window_seconds
        self.prefix = prefix
        self._fallback = InMemoryRateLimiter(limit, window_seconds)
        self._warned = False

    def hit(self, key: str) -> Tuple[bool, int]:
        window = int(time.time() // self.window_seconds)
        redis_key = f"{self.prefix}:{key}:{window}"
        try:
            pipe = self.client.pipeline()
            pipe.incr(redis_key)
            pipe.expire(redis_key, self.window_seconds * 2)
            count, _ = pipe.execute()
            self._warned = False
        except Exception as exc:  # redis.exceptions.RedisError and connection errors
            if not self._warned:
                logger.warning("Redis rate limiter unavailable (%s); using in-memory fallback.", exc)
                self._warned = True
            return self._fallback.hit(key)
        count = int(count)
        if count > self.limit:
            return False, 0
        return True, self.limit - count


def build_rate_limiter(limit: int, redis_url: Optional[str]) -> RateLimiter:
    """Return a Redis-backed limiter when redis_url is set, otherwise an in-memory one."""
    if redis_url:
        try:
            import redis

            client = redis.Redis.from_url(redis_url, socket_timeout=0.5, socket_connect_timeout=0.5)
            logger.info("Rate limiting uses Redis at %s.", redis_url.split("@")[-1])
            return RedisRateLimiter(client, limit)
        except ImportError:
            logger.warning("REDIS_URL is set but the redis package is not installed; using in-memory limiter.")
    return InMemoryRateLimiter(limit)
