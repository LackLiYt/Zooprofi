import pytest


@pytest.mark.asyncio
async def test_search_product_by_name(client, sample_product):
    resp = await client.get("/api/products", params={"search": "Premium"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 1
    assert data["products"][0]["name"] == "Premium Dog Food"


@pytest.mark.asyncio
async def test_search_no_results(client, sample_product):
    resp = await client.get("/api/products", params={"search": "zzzz-nonexistent"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 0
    assert data["products"] == []


@pytest.mark.asyncio
async def test_search_pagination(client, sample_product):
    resp = await client.get("/api/products", params={"search": "Dog", "page": 1, "limit": 5})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 1
    assert data["page"] == 1
    assert data["limit"] == 5
    assert len(data["products"]) == 1