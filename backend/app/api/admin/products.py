from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import require_admin
from app.models.user import Profile
from app.schemas.admin import AdminProductCreate, AdminProductResponse, AdminProductUpdate
from app.services.admin_service import (
    create_admin_product,
    get_admin_products,
    update_admin_product,
)

router = APIRouter()


@router.get("/products", response_model=list[AdminProductResponse])
async def list_admin_products(
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    products = await get_admin_products(db)
    return products


@router.post("/products", response_model=dict, status_code=status.HTTP_201_CREATED)
async def create_admin_product_endpoint(
    body: AdminProductCreate,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    product_id = await create_admin_product(db, admin.id, body.model_dump())
    return {"id": product_id}


@router.put("/products/{product_id}", response_model=dict)
async def update_admin_product_endpoint(
    product_id: int,
    body: AdminProductUpdate,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    await update_admin_product(db, admin.id, product_id, body.model_dump(exclude_none=True))
    return {"success": True}
