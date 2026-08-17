from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.pagination import paginate
from app.database import get_db
from app.dependencies import get_current_user
from app.models.product import Product
from app.models.wishlist import WishlistItem
from app.schemas.wishlist import WishlistItemResponse, WishlistRequest, WishlistResponse

router = APIRouter()


def _to_response(item: WishlistItem) -> WishlistItemResponse:
    images = item.product.images if item.product and item.product.images else []
    image = images[0] if images else None
    return WishlistItemResponse(
        id=item.id,
        product_id=item.product_id,
        product_name=item.product.name if item.product else None,
        product_slug=item.product.slug if item.product else None,
        product_image=image,
        price=item.product.price if item.product else None,
        currency=item.product.currency if item.product else None,
        created_at=item.created_at,
    )


@router.get("/wishlist", response_model=WishlistResponse)
async def get_wishlist(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_id = user.get("sub")
    total_result = await db.execute(
        select(func.count(WishlistItem.id)).where(WishlistItem.user_id == user_id)
    )
    total = total_result.scalar() or 0

    offset = (page - 1) * limit
    result = await db.execute(
        select(WishlistItem)
        .options(selectinload(WishlistItem.product))
        .where(WishlistItem.user_id == user_id)
        .order_by(WishlistItem.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    items = result.scalars().all()

    return paginate([_to_response(i) for i in items], total, page, limit)


@router.post("/wishlist", status_code=status.HTTP_201_CREATED)
async def add_to_wishlist(
    body: WishlistRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_id = user.get("sub")

    product_result = await db.execute(
        select(Product).where(Product.id == body.product_id, Product.is_active == True)
    )
    if not product_result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    existing = await db.execute(
        select(WishlistItem).where(
            WishlistItem.user_id == user_id,
            WishlistItem.product_id == body.product_id,
        )
    )
    if existing.scalar_one_or_none():
        return {"id": None, "already_added": True}

    item = WishlistItem(user_id=user_id, product_id=body.product_id)
    db.add(item)
    await db.commit()
    await db.refresh(item)

    return {"id": item.id, "already_added": False}


@router.delete("/wishlist/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_from_wishlist(
    product_id: int,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_id = user.get("sub")
    result = await db.execute(
        select(WishlistItem).where(
            WishlistItem.user_id == user_id,
            WishlistItem.product_id == product_id,
        )
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Item not found in wishlist",
        )

    await db.delete(item)
    await db.commit()