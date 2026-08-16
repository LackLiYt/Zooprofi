import pytest


@pytest.mark.asyncio
async def test_get_my_profile(auth_client, user):
    resp = await auth_client.get("/api/users/me")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == user["id"]
    assert data["full_name"] == "Test User"
    assert data["role"] == "customer"


@pytest.mark.asyncio
async def test_update_my_profile(auth_client):
    resp = await auth_client.put(
        "/api/users/me",
        json={"full_name": "Updated Name", "phone": "+380111111111"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["full_name"] == "Updated Name"
    assert data["phone"] == "+380111111111"


@pytest.mark.asyncio
async def test_update_my_profile_partial(auth_client, user):
    resp = await auth_client.put("/api/users/me", json={"phone": "+380222222222"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["phone"] == "+380222222222"
    assert data["full_name"] == "Test User"


@pytest.mark.asyncio
async def test_get_my_profile_requires_auth(client):
    resp = await client.get("/api/users/me")
    assert resp.status_code == 401