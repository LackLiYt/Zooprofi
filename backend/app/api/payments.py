from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models.order import Order
from app.schemas.payment import (
    CreatePaymentRequest,
    CreatePaymentResponse,
)
from app.services.email_service import send_payment_confirmation
from app.services.payment_service import (
    wayforpay_create_payment,
    wayforpay_verify_webhook_signature,
)

router = APIRouter()


@router.post("/payments/create", response_model=CreatePaymentResponse)
async def create_payment(
    body: CreatePaymentRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Order).where(Order.id == body.order_id, Order.user_id == user.get("sub"))
    )
    order = result.scalar_one_or_none()

    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )

    result = await wayforpay_create_payment(
        order_id=body.order_id,
        amount=body.amount,
        currency=body.currency,
        description=body.description,
        customer_email=body.customer_email,
        customer_phone=body.customer_phone,
        redirect_url=body.redirect_url,
        webhook_url=body.webhook_url,
    )

    if not result["success"]:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=result.get("error"),
        )

    order.payment_id = result.get("paymentId")
    await db.flush()

    return CreatePaymentResponse(
        success=True,
        payment_url=result.get("paymentUrl"),
        payment_id=result.get("paymentId"),
    )


@router.post("/payments/webhook", include_in_schema=False)
async def payment_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()

    if not wayforpay_verify_webhook_signature(body):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid signature",
        )

    order_id = body.get("orderReference")
    transaction_status = body.get("transactionStatus", "")
    reason_code = body.get("reasonCode", "")
    payment_id = body.get("transactionId")

    if not order_id:
        return {"status": "ok"}

    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if not order:
        return {"status": "ok"}

    was_paid_before = order.payment_status == "paid"

    if transaction_status in ("Approved", "Settled"):
        order.payment_status = "paid"
        if order.status == "pending":
            order.status = "confirmed"
    elif transaction_status in ("Expired", "Refunded", "RefundInProcessing"):
        order.payment_status = "refunded"
    elif reason_code in ("1101", "1102", "1103", "1104", "1111"):
        order.payment_status = "failed"
    else:
        order.payment_status = "failed"

    if payment_id:
        order.payment_id = payment_id

    await db.flush()

    if order.payment_status == "paid" and not was_paid_before:
        email = _extract_email(order)
        if email:
            await send_payment_confirmation(
                to=email,
                order_id=order_id,
                total=order.total,
                currency=order.currency,
                order_url=f"{settings.site_url}/orders/{order_id}",
            )

    return {
        "status": "ok",
        "orderReference": order_id,
        "transactionStatus": transaction_status,
    }


def _extract_email(order: Order) -> str | None:
    if order.shipping_address and isinstance(order.shipping_address, dict):
        return order.shipping_address.get("email")
    return None
