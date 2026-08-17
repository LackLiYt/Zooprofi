from datetime import datetime

from pydantic import BaseModel


class OrderItem(BaseModel):
    product_id: int
    qty: int


class CreateOrderRequest(BaseModel):
    items: list[OrderItem]
    shipping_address: dict
    payment_provider: str | None = None
    promo_code: str | None = None


class OrderItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    product_sku: str
    qty: int
    unit_price: float


class OrderResponse(BaseModel):
    id: str
    status: str
    total: float
    currency: str
    promo_code_id: int | None = None
    shipping_address: dict | None = None
    payment_provider: str | None = None
    payment_status: str
    notes: str | None = None
    created_at: datetime
    items: list[OrderItemResponse] = []


class CreateOrderResponse(BaseModel):
    order_id: str
