import asyncio
from typing import AsyncGenerator

import jwt
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, text
from sqlalchemy.dialects.sqlite.base import SQLiteTypeCompiler
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import settings
from app.database import Base, get_db
from app.main import app

# Test auth config: disable rate limiting, set known JWT secret
settings.rate_limit_enabled = False
TEST_JWT_SECRET = "test-jwt-secret"
settings.supabase_jwt_secret = TEST_JWT_SECRET

# Register auth.users stub in metadata so FK references resolve
from sqlalchemy import Column, String, Table

auth_users = Table(
    "users",
    Base.metadata,
    Column("id", String, primary_key=True),
    Column("email", String),
    schema="auth",
    extend_existing=True,
)

# Make JSONB work on SQLite by aliasing it to JSON
SQLiteTypeCompiler.visit_JSONB = lambda self, type_, **kw: self.visit_JSON(type_, **kw)
SQLiteTypeCompiler.visit_ARRAY = lambda self, type_, **kw: "TEXT"
SQLiteTypeCompiler.visit_UUID = lambda self, type_, **kw: self.visit_VARCHAR(type_, **kw)
SQLiteTypeCompiler.visit_TSVECTOR = lambda self, type_, **kw: "TEXT"
# SQLite only auto-increments INTEGER PRIMARY KEY, not BIGINT.
SQLiteTypeCompiler.visit_big_integer = lambda self, type_, **kw: "INTEGER"

TEST_DATABASE_URL = "sqlite+aiosqlite:///test.db"

engine = create_async_engine(TEST_DATABASE_URL, echo=False)
test_session_factory = async_sessionmaker(engine, expire_on_commit=False)


@event.listens_for(engine.sync_engine, "connect")
def _register_sqlite_functions(dbapi_connection, _connection_record):
    """SQLite has no gen_random_uuid(); provide one for UUID server_defaults."""
    import uuid

    dbapi_connection.create_function("gen_random_uuid", 0, lambda: uuid.uuid4().hex)


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.get_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    async with engine.begin() as conn:
        await conn.execute(text("PRAGMA foreign_keys = OFF"))
        conn = await conn.execution_options(
            schema_translate_map={"auth": None}
        )
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine.begin() as conn:
        conn = await conn.execution_options(
            schema_translate_map={"auth": None}
        )
        await conn.run_sync(Base.metadata.drop_all)


async def override_get_db() -> AsyncGenerator[AsyncSession, None]:
    async with test_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


app.dependency_overrides[get_db] = override_get_db


@pytest_asyncio.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest_asyncio.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    async with test_session_factory() as session:
        yield session


def make_token(user_id: str, email: str = "test@example.com") -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "role": "authenticated",
        "aud": "authenticated",
        "exp": 9999999999,
    }
    return jwt.encode(payload, TEST_JWT_SECRET, algorithm="HS256")


@pytest_asyncio.fixture
async def user(db_session: AsyncSession) -> dict:
    """Creates a Profile for a test user and returns dict with id, token, email."""
    from app.models.user import Profile

    user_id = "11111111-1111-1111-1111-111111111111"
    profile = Profile(id=user_id, full_name="Test User", phone="+380000000000", role="customer")
    db_session.add(profile)
    await db_session.commit()
    return {"id": user_id, "email": "test@example.com", "token": make_token(user_id)}


@pytest_asyncio.fixture
async def auth_client(client: AsyncClient, user: dict) -> AsyncClient:
    client.headers["Authorization"] = f"Bearer {user['token']}"
    return client


@pytest_asyncio.fixture
async def sample_category(db_session: AsyncSession):
    from app.models.product import Brand, Category

    cat = Category(id=1, name="Dog Food", slug="dog-food", pet_type="dog", is_active=True)
    brand = Brand(id=1, name="Brand A", slug="brand-a", is_active=True)
    db_session.add_all([cat, brand])
    await db_session.commit()
    return {"category": cat, "brand": brand}


@pytest_asyncio.fixture
async def sample_product(db_session: AsyncSession, sample_category) -> dict:
    from app.models.product import Product

    cat = sample_category["category"]
    brand = sample_category["brand"]
    product = Product(
        id=1,
        sku="SKU-001",
        name="Premium Dog Food",
        slug="premium-dog-food",
        description="High quality dog food",
        category_id=cat.id,
        brand_id=brand.id,
        price=499.99,
        currency="UAH",
        stock_qty=10,
        is_active=True,
        images=None,
    )
    db_session.add(product)
    await db_session.commit()
    return {"id": product.id, "sku": product.sku, "price": product.price, "stock_qty": product.stock_qty}
