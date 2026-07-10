from datetime import datetime

from pydantic import BaseModel


class CategoryResponse(BaseModel):
    id: int
    name: str
    slug: str
    description: str | None = None
    pet_type: str | None = None
    image_url: str | None = None
    parent_id: int | None = None


class BrandResponse(BaseModel):
    id: int
    name: str
    slug: str
    logo_url: str | None = None


class ProductListResponse(BaseModel):
    id: int
    sku: str
    name: str
    slug: str
    price: float
    compare_at_price: float | None = None
    currency: str
    stock_qty: int
    images: list[str] = []
    attributes: dict | None = None
    created_at: datetime

    category: CategoryResponse | None = None
    brand: BrandResponse | None = None


class ReviewResponse(BaseModel):
    id: int
    rating: int
    comment: str | None = None
    created_at: datetime
    user_name: str | None = None


class ProductDetailResponse(ProductListResponse):
    description: str | None = None
    source: str
    updated_at: datetime
    reviews: list[ReviewResponse] = []


class ProductListResult(BaseModel):
    products: list[ProductListResponse]
    total: int
    page: int
    limit: int
