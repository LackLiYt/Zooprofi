from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models.product import Brand, Category, Product
from app.models.review import Review
from app.schemas.product import (
    CategoryResponse,
    ProductDetailResponse,
    ProductListResponse,
    ProductListResult,
    ReviewResponse,
)

router = APIRouter()


def _build_search_filter(search: str, db: AsyncSession):
    """Use PostgreSQL full-text search when available, else ILIKE fallback."""
    if db.bind and db.bind.dialect.name == "postgresql":
        return Product.search_vector.op("@@")(
            func.websearch_to_tsquery("simple", search)
        )
    return or_(
        Product.name.ilike(f"%{search}%"),
        Product.description.ilike(f"%{search}%"),
    )


@router.get("/products", response_model=ProductListResult)
async def list_products(
    category_slug: str | None = Query(None),
    brand_slug: str | None = Query(None),
    search: str | None = Query(None),
    pet_type: str | None = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(Product)
        .options(selectinload(Product.category), selectinload(Product.brand))
        .where(Product.is_active == True)
    )

    count_query = select(func.count(Product.id)).where(Product.is_active == True)

    if category_slug:
        subq = select(Category.id).where(Category.slug == category_slug).subquery()
        query = query.where(Product.category_id == subq.c.id)
        count_query = count_query.where(Product.category_id == subq.c.id)

    if brand_slug:
        subq = select(Brand.id).where(Brand.slug == brand_slug).subquery()
        query = query.where(Product.brand_id == subq.c.id)
        count_query = count_query.where(Product.brand_id == subq.c.id)

    if pet_type:
        subq = select(Category.id).where(Category.pet_type == pet_type).subquery()
        query = query.where(Product.category_id == subq.c.id)
        count_query = count_query.where(Product.category_id == subq.c.id)

    if search:
        search_query = _build_search_filter(search, db)
        query = query.where(search_query)
        count_query = count_query.where(search_query)

    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    offset = (page - 1) * limit
    query = query.order_by(Product.created_at.desc()).offset(offset).limit(limit)
    result = await db.execute(query)
    products = result.scalars().all()

    return ProductListResult(
        products=[ProductListResponse.model_validate(p) for p in products],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/products/{slug}", response_model=ProductDetailResponse)
async def get_product(slug: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Product)
        .options(
            selectinload(Product.category),
            selectinload(Product.brand),
            selectinload(Product.reviews),
        )
        .where(Product.slug == slug, Product.is_active == True)
    )
    product = result.scalar_one_or_none()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    return ProductDetailResponse.model_validate(product)
