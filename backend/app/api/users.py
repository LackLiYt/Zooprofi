from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.dependencies import get_current_profile, get_current_user
from app.models.order import Order, OrderItem
from app.models.user import Profile
from app.schemas.order import OrderItemResponse, OrderResponse
from app.schemas.user import ProfileResponse, ProfileUpdateRequest

router = APIRouter()


@router.get("/users/me", response_model=ProfileResponse)
async def get_my_profile(profile: Profile = Depends(get_current_profile)):
    return ProfileResponse(
        id=profile.id,
        full_name=profile.full_name,
        phone=profile.phone,
        role=profile.role,
    )


@router.put("/users/me", response_model=ProfileResponse)
async def update_my_profile(
    body: ProfileUpdateRequest,
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    if body.full_name is not None:
        profile.full_name = body.full_name
    if body.phone is not None:
        profile.phone = body.phone

    await db.commit()
    await db.refresh(profile)

    return ProfileResponse(
        id=profile.id,
        full_name=profile.full_name,
        phone=profile.phone,
        role=profile.role,
    )


@router.get("/users/me/orders", response_model=list[OrderResponse])
async def get_my_orders(
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.user_id == profile.id)
        .order_by(Order.created_at.desc())
    )
    orders = result.scalars().all()

    return [
        OrderResponse(
            id=o.id,
            status=o.status,
            total=o.total,
            currency=o.currency,
            shipping_address=o.shipping_address,
            payment_provider=o.payment_provider,
            payment_status=o.payment_status,
            notes=o.notes,
            created_at=o.created_at,
            items=[
                OrderItemResponse(
                    id=i.id,
                    product_id=i.product_id,
                    product_name=i.product_name,
                    product_sku=i.product_sku,
                    qty=i.qty,
                    unit_price=i.unit_price,
                )
                for i in o.items
            ],
        )
        for o in orders
    ]
