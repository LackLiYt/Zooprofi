from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.order import Order, OrderItem
from app.models.product import Product


async def create_order(
    db: AsyncSession,
    user_id: str,
    items_data: list[dict],
    shipping_address: dict,
    payment_provider: str | None = None,
) -> str:
    product_ids = [item["product_id"] for item in items_data]

    result = await db.execute(
        select(Product).where(
            Product.id.in_(product_ids),
            Product.is_active == True,
        )
    )
    products = {p.id: p for p in result.scalars().all()}

    if len(products) != len(product_ids):
        missing = set(product_ids) - set(products.keys())
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Products not found: {missing}",
        )

    for item in items_data:
        product = products[item["product_id"]]
        if product.stock_qty < item["qty"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Insufficient stock for {product.name}",
            )

    total = sum(
        products[item["product_id"]].price * item["qty"]
        for item in items_data
    )

    order = Order(
        user_id=user_id,
        total=round(total, 2),
        shipping_address=shipping_address,
        payment_provider=payment_provider,
        status="pending",
        payment_status="pending",
    )
    db.add(order)
    await db.flush()

    order_items = []
    for item in items_data:
        product = products[item["product_id"]]
        order_items.append(
            OrderItem(
                order_id=order.id,
                product_id=product.id,
                product_name=product.name,
                product_sku=product.sku,
                qty=item["qty"],
                unit_price=product.price,
            )
        )

        product.stock_qty -= item["qty"]

    db.add_all(order_items)
    await db.flush()

    return order.id
