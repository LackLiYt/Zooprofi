import pytest


@pytest.mark.asyncio
async def test_wishlist_empty(auth_client):
    resp = await auth_client.get("/api/wishlist")
    assert resp.status_code == 200
    data = resp.json()
    assert data["items"] == []
    assert data["total"] == 0


@pytest.mark.asyncio
async def test_wishlist_add_and_list(auth_client, sample_product):
    resp = await auth_client.post("/api/wishlist", json={"product_id": sample_product["id"]})
    assert resp.status_code == 201
    assert resp.json()["already_added"] is False

    resp = await auth_client.post("/api/wishlist", json={"product_id": sample_product["id"]})
    assert resp.status_code == 201
    assert resp.json()["already_added"] is True

    resp = await auth_client.get("/api/wishlist")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 1
    assert data["items"][0]["product_id"] == sample_product["id"]
    assert data["items"][0]["product_name"] == "Premium Dog Food"


@pytest.mark.asyncio
async def test_wishlist_add_missing_product(auth_client):
    resp = await auth_client.post("/api/wishlist", json={"product_id": 999})
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_wishlist_remove(auth_client, sample_product):
    await auth_client.post("/api/wishlist", json={"product_id": sample_product["id"]})
    resp = await auth_client.delete(f"/api/wishlist/{sample_product['id']}")
    assert resp.status_code == 204

    resp = await auth_client.delete(f"/api/wishlist/{sample_product['id']}")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_wishlist_requires_auth(client):
    resp = await client.get("/api/wishlist")
    assert resp.status_code == 401