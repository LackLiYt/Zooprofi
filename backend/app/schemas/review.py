from datetime import datetime

from pydantic import BaseModel


class CreateReviewRequest(BaseModel):
    product_id: int
    rating: int
    comment: str | None = None


class ReviewResponse(BaseModel):
    id: int
    product_id: int
    rating: int
    comment: str | None = None
    is_approved: bool
    created_at: datetime
    user_id: str
    user_name: str | None = None


class ReviewListResult(BaseModel):
    reviews: list[ReviewResponse]
    total: int
