from app.core.rate_limit import InMemoryRateLimiter
from app.core.storage import ALLOWED_IMAGE_TYPES, MAX_SIZE_BYTES


def test_allowed_image_types():
    assert "image/jpeg" in ALLOWED_IMAGE_TYPES
    assert "image/png" in ALLOWED_IMAGE_TYPES
    assert "image/webp" in ALLOWED_IMAGE_TYPES


def test_max_upload_size():
    assert MAX_SIZE_BYTES > 0


def test_inmemory_rate_limiter():
    import pytest
    from app.core.rate_limit import _inmemory_limiter

    limiter = InMemoryRateLimiter()

    async def run():
        for _ in range(5):
            ok = await limiter.check("test-ip", 10, 60)
            assert ok
        ok = await limiter.check("other-ip", 10, 60)
        assert ok

    import asyncio
    asyncio.run(run())
