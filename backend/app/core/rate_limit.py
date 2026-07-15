import time
from collections import defaultdict
from typing import Callable

from fastapi import HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings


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


_inmemory_limiter = InMemoryRateLimiter()


async def check_rate_limit(request: Request) -> None:
    if not settings.rate_limit_enabled:
        return

    ip = request.client.host if request.client else "unknown"
    allowed = await _inmemory_limiter.check(
        ip, settings.rate_limit_requests, settings.rate_limit_window
    )

    if not allowed:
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
