from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import require_superadmin
from app.models.user import Profile
from app.schemas.admin import AdminUserResponse, AdminUserRoleUpdate
from app.services.admin_service import get_admin_users, update_admin_user_role

router = APIRouter()


@router.get("/users", response_model=list[AdminUserResponse])
async def list_admin_users(
    admin: Profile = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
):
    users = await get_admin_users(db)
    return users


@router.put("/users/{user_id}/role", response_model=dict)
async def update_admin_user_role_endpoint(
    user_id: str,
    body: AdminUserRoleUpdate,
    admin: Profile = Depends(require_superadmin),
    db: AsyncSession = Depends(get_db),
):
    await update_admin_user_role(db, admin.id, user_id, body.role)
    return {"success": True}
