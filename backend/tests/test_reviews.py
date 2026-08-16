import pytest


@pytest.mark.asyncio
async def test_create_review(auth_client, sample_product, user):
    resp = await auth_client.post(
        "/api/reviews",
        json={"product_id": sample_product["id"], "rating": 5, "comment": "Excellent!"},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "id" in data


@pytest.mark.asyncio
async def test_create_review_invalid_rating(auth_client, sample_product):
    resp = await auth_client.post(
        "/api/reviews",
        json={"product_id": sample_product["id"], "rating": 6},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_create_review_product_not_found(auth_client):
    resp = await auth_client.post(
        "/api/reviews",
        json={"product_id": 999999, "rating": 5},
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_duplicate_review_conflict(auth_client, sample_product):
    await auth_client.post(
        "/api/reviews",
        json={"product_id": sample_product["id"], "rating": 5},
    )
    resp = await auth_client.post(
        "/api/reviews",
        json={"product_id": sample_product["id"], "rating": 4},
    )
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_get_reviews_empty(client, sample_product):
    resp = await client.get(f"/api/products/{sample_product['id']}/reviews")
    assert resp.status_code == 200
    data = resp.json()
    assert data["reviews"] == []
    assert data["total"] == 0


@pytest.mark.asyncio
async def test_unapproved_review_not_listed(client, db_session, sample_product, user):
    from app.models.review import Review

    review = Review(
        product_id=sample_product["id"],
        user_id=user["id"],
        rating=5,
        comment="Great",
        is_approved=False,
    )
    db_session.add(review)
    await db_session.commit()

    resp = await client.get(f"/api/products/{sample_product['id']}/reviews")
    assert resp.status_code == 200
    assert resp.json()["reviews"] == []