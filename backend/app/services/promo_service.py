from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.promo import PromoCode, PromoCodeUsage


async def validate_promo_code(db: AsyncSession, code: str, subtotal: float) -> PromoCode:
    code = code.strip().upper()
    result = await db.execute(select(PromoCode).where(PromoCode.code == code))
    promo = result.scalar_one_or_none()

    if not promo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Promo code not found",
        )

    if not promo.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Promo code is not active",
        )

    if promo.expires_at and promo.expires_at < datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Promo code has expired",
        )

    if promo.max_uses is not None and promo.used_count >= promo.max_uses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Promo code usage limit reached",
        )

    if promo.min_order_total is not None and subtotal < promo.min_order_total:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Minimum order total is {promo.min_order_total:.2f}",
        )

    return promo


def compute_discount(promo: PromoCode, subtotal: float) -> float:
    if promo.discount_type == "percent":
        discount = subtotal * promo.discount_value / 100.0
    else:
        discount = promo.discount_value
    return min(round(discount, 2), subtotal)


async def apply_promo_code(
    db: AsyncSession,
    promo: PromoCode,
    user_id: str,
    order_id: str,
    discount_amount: float,
):
    promo.used_count += 1
    db.add(
        PromoCodeUsage(
            promo_code_id=promo.id,
            user_id=user_id,
            order_id=order_id,
            discount_amount=discount_amount,
        )
    )