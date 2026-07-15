from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.dependencies import require_admin
from app.models.order import Order
from app.models.user import Profile
from app.schemas.admin import AdminOrderResponse, AdminOrderStatusUpdate
from app.services.admin_service import (
    get_admin_order_detail,
    get_admin_orders,
    update_admin_order_status,
)
from app.services.email_service import send_order_status_update

router = APIRouter()


@router.get("/orders", response_model=list[AdminOrderResponse])
async def list_admin_orders(
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    orders = await get_admin_orders(db)
    return orders


@router.get("/orders/{order_id}", response_model=AdminOrderResponse)
async def get_admin_order(
    order_id: str,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    order = await get_admin_order_detail(db, order_id)
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )
    return order


@router.put("/orders/{order_id}/status", response_model=dict)
async def update_admin_order_status_endpoint(
    order_id: str,
    body: AdminOrderStatusUpdate,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    await update_admin_order_status(db, admin.id, order_id, body.status)

    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one()

    email = _extract_email(order)
    if email:
        await send_order_status_update(
            to=email,
            order_id=order_id,
            status=body.status,
            order_url=f"{settings.site_url}/orders/{order_id}",
        )

    return {"success": True}


def _extract_email(order: Order) -> str | None:
    if order.shipping_address and isinstance(order.shipping_address, dict):
        return order.shipping_address.get("email")
    return None
