from pydantic import BaseModel


class ProfileResponse(BaseModel):
    id: str
    full_name: str | None = None
    phone: str | None = None
    role: str


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = None
    phone: str | None = None
