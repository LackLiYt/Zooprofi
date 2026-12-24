from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import verify_token
from app.database import get_db
from app.models.user import Profile

security = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    payload = verify_token(credentials.credentials)
    return payload


async def get_current_profile(
    payload: dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Profile:
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )

    # Clerk tokens carry the Clerk user id in `sub`; migrated profiles link via clerk_user_id (id fallback for legacy tokens).
    result = await db.execute(
        select(Profile).where(or_(Profile.clerk_user_id == user_id, Profile.id == user_id))
    )
    profile = result.scalar_one_or_none()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found",
        )

    return profile


async def require_admin(
    profile: Profile = Depends(get_current_profile),
) -> Profile:
    if profile.role not in ("admin", "manager"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin or manager role required",
        )
    return profile


async def require_superadmin(
    profile: Profile = Depends(get_current_profile),
) -> Profile:
    if profile.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role required",
        )
    return profile
