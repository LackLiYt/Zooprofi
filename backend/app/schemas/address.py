from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AddressCreateRequest(BaseModel):
    label: str | None = None
    recipient_name: str | None = None
    phone: str | None = None
    country: str | None = None
    region: str | None = None
    city: str = Field(min_length=1)
    street: str = Field(min_length=1)
    postal_code: str | None = None
    is_default: bool = False


class AddressUpdateRequest(BaseModel):
    label: str | None = None
    recipient_name: str | None = None
    phone: str | None = None
    country: str | None = None
    region: str | None = None
    city: str | None = Field(default=None, min_length=1)
    street: str | None = Field(default=None, min_length=1)
    postal_code: str | None = None
    is_default: bool | None = None


class AddressResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    label: str | None = None
    recipient_name: str | None = None
    phone: str | None = None
    country: str | None = None
    region: str | None = None
    city: str
    street: str
    postal_code: str | None = None
    is_default: bool
    created_at: datetime
    updated_at: datetime