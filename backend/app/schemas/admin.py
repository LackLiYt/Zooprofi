from datetime import datetime

from pydantic import BaseModel


class AdminProductResponse(BaseModel):
    id: int
    sku: str
    name: str
    slug: str
    price: float
    stock_qty: int
    is_active: bool
    source: str
    updated_at: datetime
    category_name: str | None = None
    brand_name: str | None = None


class AdminProductCreate(BaseModel):
    sku: str
    name: str
    slug: str
    description: str | None = None
    category_id: int | None = None
    brand_id: int | None = None
    price: float
    compare_at_price: float | None = None
    currency: str = "UAH"
    stock_qty: int = 0
    attributes: dict | None = None
    images: list[str] = []
    is_active: bool = True


class AdminProductUpdate(BaseModel):
    sku: str | None = None
    name: str | None = None
    slug: str | None = None
    description: str | None = None
    category_id: int | None = None
    brand_id: int | None = None
    price: float | None = None
    compare_at_price: float | None = None
    currency: str | None = None
    stock_qty: int | None = None
    attributes: dict | None = None
    images: list[str] | None = None
    is_active: bool | None = None


class AdminOrderItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    product_sku: str
    qty: int
    unit_price: float


class AdminOrderResponse(BaseModel):
    id: str
    user_id: str
    status: str
    total: float
    currency: str
    payment_status: str
    payment_provider: str | None = None
    created_at: datetime
    user_name: str | None = None
    items: list[AdminOrderItemResponse] = []


class AdminOrderStatusUpdate(BaseModel):
    status: str


class AdminUserResponse(BaseModel):
    id: str
    full_name: str | None = None
    phone: str | None = None
    role: str
    created_at: datetime


class AdminUserRoleUpdate(BaseModel):
    role: str
