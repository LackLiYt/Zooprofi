from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class PromoCreateRequest(BaseModel):
    code: str = Field(min_length=1)
    discount_type: str = Field(pattern="^(percent|fixed)$")
    discount_value: float = Field(gt=0)
    min_order_total: float | None = Field(default=None, ge=0)
    max_uses: int | None = Field(default=None, gt=0)
    expires_at: datetime | None = None
    is_active: bool = True


class PromoUpdateRequest(BaseModel):
    discount_type: str | None = Field(default=None, pattern="^(percent|fixed)$")
    discount_value: float | None = Field(default=None, gt=0)
    min_order_total: float | None = Field(default=None, ge=0)
    max_uses: int | None = Field(default=None, gt=0)
    expires_at: datetime | None = None
    is_active: bool | None = None


class PromoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    discount_type: str
    discount_value: float
    min_order_total: float | None = None
    max_uses: int | None = None
    used_count: int
    expires_at: datetime | None = None
    is_active: bool
    created_at: datetime


class PromoApplyRequest(BaseModel):
    code: str = Field(min_length=1)
    subtotal: float = Field(ge=0)


class PromoApplyResponse(BaseModel):
    code: str
    discount_type: str
    discount_value: float
    discount_amount: float
    subtotal: float
    total: float