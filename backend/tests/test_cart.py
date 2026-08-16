import pytest


@pytest.mark.asyncio
async def test_get_empty_cart(auth_client):
    resp = await auth_client.get("/api/cart")
    assert resp.status_code == 200
    data = resp.json()
    assert "id" in data
    assert data["items"] == []


@pytest.mark.asyncio
async def test_add_cart_item(auth_client, sample_product):
    resp = await auth_client.post(
        "/api/cart/items",
        json={"product_id": sample_product["id"], "qty": 2},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert len(data["items"]) == 1
    assert data["items"][0]["product_id"] == sample_product["id"]
    assert data["items"][0]["qty"] == 2
    assert data["items"][0]["product_name"] == "Premium Dog Food"


@pytest.mark.asyncio
async def test_add_cart_item_accumulates_qty(auth_client, sample_product):
    await auth_client.post(
        "/api/cart/items",
        json={"product_id": sample_product["id"], "qty": 2},
    )
    resp = await auth_client.post(
        "/api/cart/items",
        json={"product_id": sample_product["id"], "qty": 3},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert len(data["items"]) == 1
    assert data["items"][0]["qty"] == 5


@pytest.mark.asyncio
async def test_add_inactive_product_fails(auth_client, db_session):
    from app.models.product import Product

    inactive = Product(
        sku="SKU-999", name="Hidden", slug="hidden", price=1.0, stock_qty=1, is_active=False
    )
    db_session.add(inactive)
    await db_session.commit()

    resp = await auth_client.post(
        "/api/cart/items",
        json={"product_id": inactive.id, "qty": 1},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_update_cart_item_qty(auth_client, sample_product):
    created = await auth_client.post(
        "/api/cart/items",
        json={"product_id": sample_product["id"], "qty": 2},
    )
    item_id = created.json()["items"][0]["id"]

    resp = await auth_client.put(f"/api/cart/items/{item_id}", json={"qty": 7})
    assert resp.status_code == 200
    data = resp.json()
    assert data["items"][0]["qty"] == 7


@pytest.mark.asyncio
async def test_delete_cart_item(auth_client, sample_product):
    created = await auth_client.post(
        "/api/cart/items",
        json={"product_id": sample_product["id"], "qty": 1},
    )
    item_id = created.json()["items"][0]["id"]

    resp = await auth_client.delete(f"/api/cart/items/{item_id}")
    assert resp.status_code == 204

    cart = await auth_client.get("/api/cart")
    assert cart.json()["items"] == []


@pytest.mark.asyncio
async def test_cart_requires_auth(client):
    resp = await client.get("/api/cart")
    assert resp.status_code == 401