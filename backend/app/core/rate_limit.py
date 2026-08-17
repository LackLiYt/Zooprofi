import time
from collections import defaultdict
from typing import Callable

from fastapi import HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings
from app.core.cache import get_redis


class InMemoryRateLimiter:
    """Per-IP sliding window rate limiter (fallback when Redis is down)."""

    def __init__(self):
        self._windows: dict[str, list[float]] = defaultdict(list)

    async def check(self, ip: str, max_requests: int, window_sec: int) -> bool:
        now = time.time()
        window_start = now - window_sec
        self._windows[ip] = [t for t in self._windows[ip] if t > window_start]

        if len(self._windows[ip]) >= max_requests:
            return False

        self._windows[ip].append(now)
        return True


class RedisRateLimiter:
    """Fixed-window rate limiter backed by Redis (INCR + EXPIRE)."""

    def __init__(self):
        self._key_prefix = "rl:"

    async def check(self, ip: str, max_requests: int, window_sec: int) -> bool:
        r = await get_redis()
        if not r:
            raise ConnectionError("Redis unavailable")
        key = f"{self._key_prefix}{ip}:{int(time.time()) // window_sec}"
        try:
            count = await r.incr(key)
            if count == 1:
                await r.expire(key, window_sec)
            return count <= max_requests
        except Exception:
            raise ConnectionError("Redis operation failed")


_inmemory_limiter = InMemoryRateLimiter()
_redis_limiter = RedisRateLimiter()


async def check_rate_limit(request: Request) -> None:
    if not settings.rate_limit_enabled:
        return

    ip = request.client.host if request.client else "unknown"
    backend = settings.rate_limit_backend
    allowed: bool | None = None

    if backend in ("auto", "redis"):
        try:
            allowed = await _redis_limiter.check(
                ip, settings.rate_limit_requests, settings.rate_limit_window
            )
        except ConnectionError:
            if backend == "redis":
                allowed = True  # fail-open: don't block traffic when Redis is required but down
            else:
                allowed = None  # fall back to memory

    if allowed is None and backend in ("auto", "memory"):
        allowed = await _inmemory_limiter.check(
            ip, settings.rate_limit_requests, settings.rate_limit_window
        )

    if allowed is False:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit exceeded: {settings.rate_limit_requests} requests per {settings.rate_limit_window}s",
        )


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        if request.url.path.startswith(("/api/", "/docs", "/openapi.json")):
            try:
                await check_rate_limit(request)
            except HTTPException as exc:
                return JSONResponse(
                    status_code=exc.status_code,
                    content={"detail": exc.detail},
                )
        return await call_next(request)