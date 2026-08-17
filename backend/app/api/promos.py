from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user, require_admin
from app.models.promo import PromoCode
from app.models.user import Profile
from app.schemas.promo import (
    PromoApplyRequest,
    PromoApplyResponse,
    PromoCreateRequest,
    PromoResponse,
    PromoUpdateRequest,
)
from app.services.promo_service import compute_discount, validate_promo_code

router = APIRouter()


@router.post("/promos/validate", response_model=PromoApplyResponse)
async def validate_promo(
    body: PromoApplyRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Check a promo code is valid and return the discount for the given subtotal.

    Actual discounting happens inside order creation; this endpoint lets the
    checkout UI preview the discount before submitting.
    """
    promo = await validate_promo_code(db, body.code, body.subtotal)
    discount = compute_discount(promo, body.subtotal)
    return PromoApplyResponse(
        code=promo.code,
        discount_type=promo.discount_type,
        discount_value=promo.discount_value,
        discount_amount=discount,
        subtotal=body.subtotal,
        total=round(body.subtotal - discount, 2),
    )


@router.get("/admin/promos", response_model=list[PromoResponse])
async def list_promos(
    profile: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(PromoCode).order_by(PromoCode.created_at.desc()))
    return result.scalars().all()


@router.post("/admin/promos", status_code=status.HTTP_201_CREATED, response_model=PromoResponse)
async def create_promo(
    body: PromoCreateRequest,
    profile: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    code = body.code.strip().upper()
    existing = await db.execute(select(PromoCode).where(PromoCode.code == code))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Promo code already exists",
        )

    promo = PromoCode(code=code, **body.model_dump(exclude={"code"}))
    db.add(promo)
    await db.commit()
    await db.refresh(promo)
    return promo


@router.patch("/admin/promos/{promo_id}", response_model=PromoResponse)
async def update_promo(
    promo_id: int,
    body: PromoUpdateRequest,
    profile: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(PromoCode).where(PromoCode.id == promo_id))
    promo = result.scalar_one_or_none()
    if not promo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Promo code not found",
        )

    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(promo, key, value)

    await db.commit()
    await db.refresh(promo)
    return promo


@router.delete("/admin/promos/{promo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_promo(
    promo_id: int,
    profile: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(PromoCode).where(PromoCode.id == promo_id))
    promo = result.scalar_one_or_none()
    if not promo:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Promo code not found",
        )

    await db.delete(promo)
    await db.commit()