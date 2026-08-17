import pytest

ADDRESS_PAYLOAD = {
    "label": "Home",
    "recipient_name": "Test User",
    "phone": "+380000000000",
    "city": "Kyiv",
    "street": "Khreshchatyk 1",
    "postal_code": "01001",
}


@pytest.mark.asyncio
async def test_addresses_empty(auth_client):
    resp = await auth_client.get("/api/addresses")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_create_address(auth_client):
    resp = await auth_client.post("/api/addresses", json=ADDRESS_PAYLOAD)
    assert resp.status_code == 201
    data = resp.json()
    assert data["city"] == "Kyiv"
    assert data["is_default"] is False
    return data


@pytest.mark.asyncio
async def test_create_default_address_unset_others(auth_client):
    await auth_client.post("/api/addresses", json=ADDRESS_PAYLOAD)
    second = {**ADDRESS_PAYLOAD, "label": "Office", "is_default": True}
    resp = await auth_client.post("/api/addresses", json=second)
    assert resp.status_code == 201
    assert resp.json()["is_default"] is True

    list_resp = await auth_client.get("/api/addresses")
    items = list_resp.json()
    defaults = [a for a in items if a["is_default"]]
    assert len(defaults) == 1
    assert defaults[0]["label"] == "Office"


@pytest.mark.asyncio
async def test_update_address(auth_client):
    created = (await auth_client.post("/api/addresses", json=ADDRESS_PAYLOAD)).json()
    resp = await auth_client.patch(
        f"/api/addresses/{created['id']}",
        json={"city": "Lviv", "is_default": True},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["city"] == "Lviv"
    assert data["is_default"] is True


@pytest.mark.asyncio
async def test_delete_address(auth_client):
    created = (await auth_client.post("/api/addresses", json=ADDRESS_PAYLOAD)).json()
    resp = await auth_client.delete(f"/api/addresses/{created['id']}")
    assert resp.status_code == 204
    resp = await auth_client.delete(f"/api/addresses/{created['id']}")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_address_isolation(auth_client, client, user):
    created = (await auth_client.post("/api/addresses", json=ADDRESS_PAYLOAD)).json()

    from tests.conftest import make_token

    other_user_id = "22222222-2222-2222-2222-222222222222"
    other_client_headers = {"Authorization": f"Bearer {make_token(other_user_id)}"}
    client.headers.update(other_client_headers)

    resp = await client.get("/api/addresses")
    assert resp.status_code == 200
    assert resp.json() == []

    resp = await client.get(f"/api/addresses/{created['id']}")
    assert resp.status_code == 404