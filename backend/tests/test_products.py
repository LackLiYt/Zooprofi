import pytest
from sqlalchemy import select

from app.models.product import Product


@pytest.mark.asyncio
async def test_list_products_empty(client):
    resp = await client.get("/api/products")
    assert resp.status_code == 200
    data = resp.json()
    assert data["products"] == []
    assert data["total"] == 0


@pytest.mark.asyncio
async def test_list_categories(client):
    resp = await client.get("/api/categories")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
async def test_list_brands(client):
    resp = await client.get("/api/brands")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)
