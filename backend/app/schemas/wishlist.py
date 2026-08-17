from datetime import datetime

from pydantic import BaseModel


class WishlistItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str | None = None
    product_slug: str | None = None
    product_image: str | None = None
    price: float | None = None
    currency: str | None = None
    created_at: datetime


class WishlistRequest(BaseModel):
    product_id: int


class WishlistResponse(BaseModel):
    items: list[WishlistItemResponse]
    total: int
    page: int
    limit: int
    pages: int