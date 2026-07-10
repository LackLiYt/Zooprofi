from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.order import Order, OrderItem
from app.models.product import Brand, Category, Product
from app.models.sync import AdminAuditLog
from app.models.user import Profile


async def audit_log(
    db: AsyncSession,
    actor_id: str,
    action: str,
    target_table: str,
    target_id: str | None = None,
    details: dict | None = None,
):
    log = AdminAuditLog(
        actor_id=actor_id,
        action=action,
        target_table=target_table,
        target_id=target_id,
        details=details,
    )
    db.add(log)


async def get_admin_products(db: AsyncSession) -> list[dict]:
    result = await db.execute(
        select(
            Product.id,
            Product.sku,
            Product.name,
            Product.slug,
            Product.price,
            Product.stock_qty,
            Product.is_active,
            Product.source,
            Product.updated_at,
            Category.name.label("category_name"),
            Brand.name.label("brand_name"),
        )
        .outerjoin(Category, Product.category_id == Category.id)
        .outerjoin(Brand, Product.brand_id == Brand.id)
        .order_by(Product.updated_at.desc())
    )
    return [
        {
            "id": r.id,
            "sku": r.sku,
            "name": r.name,
            "slug": r.slug,
            "price": r.price,
            "stock_qty": r.stock_qty,
            "is_active": r.is_active,
            "source": r.source,
            "updated_at": r.updated_at,
            "category_name": r.category_name,
            "brand_name": r.brand_name,
        }
        for r in result
    ]


async def create_admin_product(
    db: AsyncSession, actor_id: str, data: dict
) -> int:
    product = Product(**data)
    db.add(product)
    await db.flush()

    await audit_log(
        db, actor_id, "create", "products", str(product.id), data
    )

    return product.id


async def update_admin_product(
    db: AsyncSession, actor_id: str, product_id: int, data: dict
):
    result = await db.execute(select(Product).where(Product.id == product_id))
    product = result.scalar_one_or_none()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    changed = {}
    for key, value in data.items():
        if value is not None and getattr(product, key) != value:
            changed[key] = {"from": getattr(product, key), "to": value}
            setattr(product, key, value)

    if changed:
        await audit_log(
            db, actor_id, "update", "products", str(product_id), changed
        )


async def get_admin_orders(db: AsyncSession) -> list[dict]:
    result = await db.execute(
        select(
            Order.id,
            Order.user_id,
            Order.status,
            Order.total,
            Order.currency,
            Order.payment_status,
            Order.payment_provider,
            Order.created_at,
            Profile.full_name.label("user_name"),
        )
        .outerjoin(Profile, Order.user_id == Profile.id)
        .order_by(Order.created_at.desc())
    )
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "status": r.status,
            "total": r.total,
            "currency": r.currency,
            "payment_status": r.payment_status,
            "payment_provider": r.payment_provider,
            "created_at": r.created_at,
            "user_name": r.user_name,
        }
        for r in result
    ]


async def get_admin_order_detail(db: AsyncSession, order_id: str) -> dict | None:
    result = await db.execute(
        select(
            Order.id,
            Order.user_id,
            Order.status,
            Order.total,
            Order.currency,
            Order.payment_status,
            Order.payment_provider,
            Order.shipping_address,
            Order.notes,
            Order.created_at,
            Profile.full_name.label("user_name"),
        )
        .outerjoin(Profile, Order.user_id == Profile.id)
        .where(Order.id == order_id)
    )
    row = result.one_or_none()
    if not row:
        return None

    items_result = await db.execute(
        select(OrderItem).where(OrderItem.order_id == order_id)
    )
    items = items_result.scalars().all()

    return {
        "id": row.id,
        "user_id": row.user_id,
        "status": row.status,
        "total": row.total,
        "currency": row.currency,
        "payment_status": row.payment_status,
        "payment_provider": row.payment_provider,
        "shipping_address": row.shipping_address,
        "notes": row.notes,
        "created_at": row.created_at,
        "user_name": row.user_name,
        "items": [
            {
                "id": item.id,
                "product_id": item.product_id,
                "product_name": item.product_name,
                "product_sku": item.product_sku,
                "qty": item.qty,
                "unit_price": item.unit_price,
            }
            for item in items
        ],
    }


async def update_admin_order_status(
    db: AsyncSession, actor_id: str, order_id: str, status: str
):
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()

    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )

    order.status = status
    await audit_log(
        db, actor_id, "update_status", "orders", order_id, {"status": status}
    )


async def get_admin_users(db: AsyncSession):
    result = await db.execute(
        select(Profile).order_by(Profile.created_at.desc())
    )
    return result.scalars().all()


async def update_admin_user_role(
    db: AsyncSession, actor_id: str, user_id: str, role: str
):
    if role not in ("customer", "manager", "admin"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role: {role}",
        )

    result = await db.execute(select(Profile).where(Profile.id == user_id))
    profile = result.scalar_one_or_none()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    old_role = profile.role
    profile.role = role

    await audit_log(
        db,
        actor_id,
        "update_role",
        "profiles",
        user_id,
        {"from": old_role, "to": role},
    )
