from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.dependencies import get_current_user
from app.models.cart import Cart, CartItem
from app.models.product import Product
from app.schemas.cart import (
    AddCartItemRequest,
    CartItemResponse,
    CartResponse,
    UpdateCartItemRequest,
)

router = APIRouter()


async def _get_or_create_cart(user_id: str, db: AsyncSession) -> Cart:
    result = await db.execute(
        select(Cart).where(Cart.user_id == user_id)
    )
    cart = result.scalar_one_or_none()
    if not cart:
        cart = Cart(user_id=user_id)
        db.add(cart)
        await db.commit()
        await db.refresh(cart)
    return cart


@router.get("/cart", response_model=CartResponse)
async def get_cart(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cart = await _get_or_create_cart(user["sub"], db)
    result = await db.execute(
        select(CartItem)
        .options(selectinload(CartItem.product))
        .where(CartItem.cart_id == cart.id)
    )
    items = result.scalars().all()

    return CartResponse(
        id=cart.id,
        items=[
            CartItemResponse(
                id=item.id,
                product_id=item.product_id,
                product_name=item.product.name if item.product else None,
                product_slug=item.product.slug if item.product else None,
                product_image=(
                    item.product.images[0]
                    if item.product and item.product.images
                    else None
                ),
                price=item.product.price if item.product else None,
                qty=item.qty,
            )
            for item in items
        ],
    )


@router.post("/cart/items", response_model=CartResponse, status_code=status.HTTP_201_CREATED)
async def add_cart_item(
    body: AddCartItemRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    product_result = await db.execute(
        select(Product).where(Product.id == body.product_id)
    )
    product = product_result.scalar_one_or_none()
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )
    if not product.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Product is not available",
        )

    cart = await _get_or_create_cart(user["sub"], db)

    existing_result = await db.execute(
        select(CartItem).where(
            CartItem.cart_id == cart.id,
            CartItem.product_id == body.product_id,
        )
    )
    existing = existing_result.scalar_one_or_none()

    if existing:
        existing.qty += body.qty
    else:
        item = CartItem(cart_id=cart.id, product_id=body.product_id, qty=body.qty)
        db.add(item)

    await db.commit()

    result = await db.execute(
        select(CartItem)
        .options(selectinload(CartItem.product))
        .where(CartItem.cart_id == cart.id)
    )
    items = result.scalars().all()

    return CartResponse(
        id=cart.id,
        items=[
            CartItemResponse(
                id=item.id,
                product_id=item.product_id,
                product_name=item.product.name if item.product else None,
                product_slug=item.product.slug if item.product else None,
                product_image=(
                    item.product.images[0]
                    if item.product and item.product.images
                    else None
                ),
                price=item.product.price if item.product else None,
                qty=item.qty,
            )
            for item in items
        ],
    )


@router.put("/cart/items/{item_id}", response_model=CartResponse)
async def update_cart_item(
    item_id: int,
    body: UpdateCartItemRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(CartItem)
        .options(selectinload(CartItem.product))
        .join(Cart)
        .where(CartItem.id == item_id, Cart.user_id == user["sub"])
    )
    item = result.scalar_one_or_none()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cart item not found",
        )

    if body.qty < 1:
        await db.delete(item)
    else:
        item.qty = body.qty

    await db.commit()

    cart_result = await db.execute(
        select(CartItem)
        .options(selectinload(CartItem.product))
        .where(CartItem.cart_id == item.cart_id)
    )
    items = cart_result.scalars().all()

    return CartResponse(
        id=item.cart_id,
        items=[
            CartItemResponse(
                id=i.id,
                product_id=i.product_id,
                product_name=i.product.name if i.product else None,
                product_slug=i.product.slug if i.product else None,
                product_image=(
                    i.product.images[0]
                    if i.product and i.product.images
                    else None
                ),
                price=i.product.price if i.product else None,
                qty=i.qty,
            )
            for i in items
        ],
    )


@router.delete("/cart/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_cart_item(
    item_id: int,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(CartItem)
        .join(Cart)
        .where(CartItem.id == item_id, Cart.user_id == user["sub"])
    )
    item = result.scalar_one_or_none()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cart item not found",
        )

    await db.delete(item)
    await db.commit()
