from datetime import datetime

from pydantic import BaseModel


class CartItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str | None = None
    product_slug: str | None = None
    product_image: str | None = None
    price: float | None = None
    qty: int


class CartResponse(BaseModel):
    id: str
    items: list[CartItemResponse] = []


class AddCartItemRequest(BaseModel):
    product_id: int
    qty: int = 1


class UpdateCartItemRequest(BaseModel):
    qty: int
