import pytest


async def _create_promo(db_session, code="SAVE10", discount_type="percent", **kwargs):
    from app.models.promo import PromoCode

    promo = PromoCode(
        code=code,
        discount_type=discount_type,
        discount_value=kwargs.pop("discount_value", 10.0),
        **kwargs,
    )
    db_session.add(promo)
    await db_session.commit()
    return promo


@pytest.mark.asyncio
async def test_validate_percent_promo(auth_client, db_session):
    await _create_promo(db_session, code="SAVE10")
    resp = await auth_client.post(
        "/api/promos/validate", json={"code": "save10", "subtotal": 1000.0}
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["discount_type"] == "percent"
    assert data["discount_amount"] == 100.0
    assert data["total"] == 900.0


@pytest.mark.asyncio
async def test_validate_fixed_promo(auth_client, db_session):
    await _create_promo(db_session, code="FIX50", discount_type="fixed", discount_value=50.0)
    resp = await auth_client.post(
        "/api/promos/validate", json={"code": "FIX50", "subtotal": 300.0}
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["discount_amount"] == 50.0
    assert data["total"] == 250.0


@pytest.mark.asyncio
async def test_validate_fixed_promo_capped_at_subtotal(auth_client, db_session):
    await _create_promo(db_session, code="FIX200", discount_type="fixed", discount_value=200.0)
    resp = await auth_client.post(
        "/api/promos/validate", json={"code": "FIX200", "subtotal": 100.0}
    )
    assert resp.status_code == 200
    assert resp.json()["discount_amount"] == 100.0
    assert resp.json()["total"] == 0.0


@pytest.mark.asyncio
async def test_validate_min_order_total(auth_client, db_session):
    await _create_promo(db_session, code="MIN500", min_order_total=500.0)
    resp = await auth_client.post(
        "/api/promos/validate", json={"code": "MIN500", "subtotal": 300.0}
    )
    assert resp.status_code == 400

    resp = await auth_client.post(
        "/api/promos/validate", json={"code": "MIN500", "subtotal": 600.0}
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_validate_inactive_and_missing(auth_client, db_session):
    await _create_promo(db_session, code="OFF", is_active=False)

    resp = await auth_client.post(
        "/api/promos/validate", json={"code": "OFF", "subtotal": 100.0}
    )
    assert resp.status_code == 400

    resp = await auth_client.post(
        "/api/promos/validate", json={"code": "NOPE", "subtotal": 100.0}
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_validate_max_uses(auth_client, db_session):
    await _create_promo(db_session, code="LIMIT1", max_uses=1)
    from app.models.promo import PromoCode

    promo = (await db_session.execute(
        __import__("sqlalchemy").select(PromoCode).where(PromoCode.code == "LIMIT1")
    )).scalar_one()
    promo.used_count = 1
    await db_session.commit()

    resp = await auth_client.post(
        "/api/promos/validate", json={"code": "LIMIT1", "subtotal": 100.0}
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_create_order_with_promo(auth_client, sample_product, db_session):
    await _create_promo(db_session, code="SAVE10")

    resp = await auth_client.post(
        "/api/orders",
        json={
            "items": [{"product_id": sample_product["id"], "qty": 2}],
            "shipping_address": {"city": "Kyiv", "street": "Test 1"},
            "promo_code": "save10",
        },
    )
    assert resp.status_code == 201
    order_id = resp.json()["order_id"]

    from app.models.order import Order

    result = await db_session.execute(
        __import__("sqlalchemy").select(Order).where(Order.id == order_id)
    )
    order = result.scalar_one()
    assert order.total == round(499.99 * 2 * 0.9, 2)
    assert order.promo_code_id is not None


@pytest.mark.asyncio
async def test_create_order_invalid_promo(auth_client, sample_product):
    resp = await auth_client.post(
        "/api/orders",
        json={
            "items": [{"product_id": sample_product["id"], "qty": 1}],
            "shipping_address": {"city": "Kyiv", "street": "Test 1"},
            "promo_code": "DOESNOTEXIST",
        },
    )
    assert resp.status_code == 404