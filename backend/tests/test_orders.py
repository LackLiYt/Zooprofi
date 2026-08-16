import pytest
from sqlalchemy import select

from app.models.order import Order


@pytest.mark.asyncio
async def test_create_order_success(auth_client, sample_product):
    resp = await auth_client.post(
        "/api/orders",
        json={
            "items": [{"product_id": sample_product["id"], "qty": 2}],
            "shipping_address": {"city": "Kyiv", "street": "Main St 1"},
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "order_id" in data


@pytest.mark.asyncio
async def test_create_order_insufficient_stock(auth_client, sample_product):
    resp = await auth_client.post(
        "/api/orders",
        json={
            "items": [{"product_id": sample_product["id"], "qty": 999}],
            "shipping_address": {"city": "Kyiv"},
        },
    )
    assert resp.status_code == 400
    assert "Insufficient stock" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_create_order_product_not_found(auth_client):
    resp = await auth_client.post(
        "/api/orders",
        json={
            "items": [{"product_id": 999999, "qty": 1}],
            "shipping_address": {"city": "Kyiv"},
        },
    )
    assert resp.status_code == 400
    assert "Products not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_create_order_decrements_stock(auth_client, db_session, sample_product):
    resp = await auth_client.post(
        "/api/orders",
        json={
            "items": [{"product_id": sample_product["id"], "qty": 3}],
            "shipping_address": {"city": "Kyiv"},
        },
    )
    assert resp.status_code == 201

    # Create order is called via endpoint which commits; query product stock fresh
    db_session.expire_all()
    from app.models.product import Product

    result = await db_session.execute(
        select(Product).where(Product.id == sample_product["id"])
    )
    product = result.scalar_one()
    assert product.stock_qty == sample_product["stock_qty"] - 3


@pytest.mark.asyncio
async def test_get_my_orders(auth_client, sample_product, user):
    await auth_client.post(
        "/api/orders",
        json={
            "items": [{"product_id": sample_product["id"], "qty": 1}],
            "shipping_address": {"city": "Kyiv"},
        },
    )
    resp = await auth_client.get("/api/users/me/orders")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1


@pytest.mark.asyncio
async def test_get_order_requires_auth(client, sample_product):
    resp = await client.get("/api/orders/nonexistent-id")
    assert resp.status_code == 401