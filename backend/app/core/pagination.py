from typing import Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class PageParams(BaseModel):
    page: int = 1
    limit: int = 20


class PaginatedResult(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    limit: int
    pages: int


def paginate(items: list[T], total: int, page: int, limit: int) -> PaginatedResult[T]:
    pages = (total + limit - 1) // limit if limit > 0 else 0
    return PaginatedResult(
        items=items,
        total=total,
        page=page,
        limit=limit,
        pages=pages,
    )