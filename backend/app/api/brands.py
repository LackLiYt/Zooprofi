from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.product import Brand
from app.schemas.product import BrandResponse

router = APIRouter()


@router.get("/brands", response_model=list[BrandResponse])
async def list_brands(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Brand).where(Brand.is_active == True).order_by(Brand.name)
    )
    return result.scalars().all()
