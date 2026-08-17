from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_profile, get_current_user
from app.models.order import Order, OrderItem
from app.models.user import Profile
from app.schemas.order import (
    CreateOrderRequest,
    CreateOrderResponse,
    OrderItemResponse,
    OrderResponse,
)
from app.services.email_service import send_order_confirmation
from app.services.order_service import create_order

router = APIRouter()


@router.post("/orders", response_model=CreateOrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order_endpoint(
    body: CreateOrderRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_id = user.get("sub")
    email = user.get("email", "")

    order_id = await create_order(
        db=db,
        user_id=user_id,
        items_data=[item.model_dump() for item in body.items],
        shipping_address=body.shipping_address,
        payment_provider=body.payment_provider,
        promo_code=body.promo_code,
    )

    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.id == order_id)
    )
    order = result.scalar_one()

    if email:
        await send_order_confirmation(
            to=email,
            order_id=order_id,
            total=order.total,
            currency=order.currency,
            created_at=order.created_at.strftime("%d.%m.%Y %H:%M"),
            items=[
                {"name": item.product_name, "qty": item.qty, "price": item.unit_price}
                for item in order.items
            ],
            order_url=f"{settings.site_url}/orders/{order_id}",
        )

    return CreateOrderResponse(order_id=order_id)


@router.get("/orders/{order_id}", response_model=OrderResponse)
async def get_order(
    order_id: str,
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.id == order_id)
    )
    order = result.scalar_one_or_none()

    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )

    if order.user_id != profile.id and profile.role not in ("admin", "manager"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied",
        )

    return OrderResponse(
        id=order.id,
        status=order.status,
        total=order.total,
        currency=order.currency,
        promo_code_id=order.promo_code_id,
        shipping_address=order.shipping_address,
        payment_provider=order.payment_provider,
        payment_status=order.payment_status,
        notes=order.notes,
        created_at=order.created_at,
        items=[
            OrderItemResponse(
                id=item.id,
                product_id=item.product_id,
                product_name=item.product_name,
                product_sku=item.product_sku,
                qty=item.qty,
                unit_price=item.unit_price,
            )
            for item in order.items
        ],
    )
