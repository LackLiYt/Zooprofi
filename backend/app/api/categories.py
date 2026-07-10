from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.product import Category
from app.schemas.product import CategoryResponse

router = APIRouter()


@router.get("/categories", response_model=list[CategoryResponse])
async def list_categories(
    pet_type: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    query = select(Category).where(Category.is_active == True).order_by(Category.name)
    if pet_type:
        query = query.where(Category.pet_type == pet_type)

    result = await db.execute(query)
    return result.scalars().all()
