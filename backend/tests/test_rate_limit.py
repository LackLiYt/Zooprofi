import pytest

from app.config import settings
from app.core.rate_limit import InMemoryRateLimiter, check_rate_limit


def test_inmemory_rate_limiter_block_after_limit():
    limiter = InMemoryRateLimiter()

    async def run():
        for _ in range(3):
            assert await limiter.check("block-ip", 3, 60)
        assert await limiter.check("block-ip", 3, 60) is False
        assert await limiter.check("other-ip", 3, 60)

    import asyncio

    asyncio.run(run())


@pytest.mark.asyncio
async def test_check_rate_limit_memory_backend():
    old_enabled = settings.rate_limit_enabled
    old_backend = settings.rate_limit_backend
    old_requests = settings.rate_limit_requests
    old_window = settings.rate_limit_window

    settings.rate_limit_enabled = True
    settings.rate_limit_backend = "memory"
    settings.rate_limit_requests = 2
    settings.rate_limit_window = 60

    try:
        from fastapi import Request
        from fastapi.datastructures import Headers
        from starlette.requests import HTTPConnection, Scope

        async def make_request() -> Request:
            scope: Scope = {
                "type": "http",
                "asgi": {"version": "3.0"},
                "http_version": "1.1",
                "method": "GET",
                "scheme": "http",
                "path": "/api/test",
                "raw_path": b"/api/test",
                "query_string": b"",
                "root_path": "",
                "headers": [],
                "client": ("127.0.0.1", 12345),
                "server": ("test", 80),
            }
            return Request(scope, receive=lambda: _noop())

        async def _noop():
            return {"type": "http.request", "body": b"", "more_body": False}

        req1 = await make_request()
        await check_rate_limit(req1)  # 1st -> ok
        req2 = await make_request()
        await check_rate_limit(req2)  # 2nd -> ok

        req3 = await make_request()
        with pytest.raises(Exception) as exc_info:
            await check_rate_limit(req3)  # 3rd -> blocked
        assert "Rate limit exceeded" in str(exc_info.value)
    finally:
        settings.rate_limit_enabled = old_enabled
        settings.rate_limit_backend = old_backend
        settings.rate_limit_requests = old_requests
        settings.rate_limit_window = old_window