from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.dependencies import get_current_user
from app.models.product import Product
from app.models.review import Review
from app.schemas.review import CreateReviewRequest, ReviewListResult, ReviewResponse

router = APIRouter()


@router.post("/reviews", status_code=status.HTTP_201_CREATED)
async def create_review(
    body: CreateReviewRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if body.rating < 1 or body.rating > 5:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Rating must be between 1 and 5",
        )

    product_result = await db.execute(
        select(Product).where(Product.id == body.product_id, Product.is_active == True)
    )
    if not product_result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    user_id = user.get("sub")
    existing = await db.execute(
        select(Review).where(
            Review.product_id == body.product_id,
            Review.user_id == user_id,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already reviewed this product",
        )

    review = Review(
        product_id=body.product_id,
        user_id=user_id,
        rating=body.rating,
        comment=body.comment,
        is_approved=False,
    )
    db.add(review)
    await db.flush()

    return {"id": review.id}


@router.get("/products/{product_id}/reviews", response_model=ReviewListResult)
async def get_product_reviews(
    product_id: int,
    db: AsyncSession = Depends(get_db),
):
    total_result = await db.execute(
        select(func.count(Review.id)).where(
            Review.product_id == product_id,
            Review.is_approved == True,
        )
    )
    total = total_result.scalar() or 0

    result = await db.execute(
        select(Review)
        .where(Review.product_id == product_id, Review.is_approved == True)
        .order_by(Review.created_at.desc())
    )
    reviews = result.scalars().all()

    return ReviewListResult(
        reviews=[
            ReviewResponse(
                id=r.id,
                product_id=r.product_id,
                rating=r.rating,
                comment=r.comment,
                is_approved=r.is_approved,
                created_at=r.created_at,
                user_id=r.user_id,
                user_name=None,
            )
            for r in reviews
        ],
        total=total,
    )
