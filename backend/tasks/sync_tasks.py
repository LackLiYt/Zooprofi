import logging
from datetime import datetime, timezone

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session_factory
from app.models.product import Brand, Category, Product
from app.models.sync import SyncLog
from app.services.sync_service import get_excel_rows, normalize_diff, update_excel_cell

logger = logging.getLogger(__name__)


async def sync_inbound_task() -> dict[str, int]:
    """Full inbound sync: Excel → DB.
    Run as a Temporal activity (tasks are wrapped in app/temporal/activities.py).
    """
    async with async_session_factory() as db:
        try:
            excel_rows = await get_excel_rows()
            if not excel_rows:
                return {"created": 0, "updated": 0, "errors": 0}

            db_products_result = await db.execute(
                select(
                    Product.id,
                    Product.sku,
                    Product.name,
                    Product.description,
                    Product.price,
                    Product.compare_at_price,
                    Product.stock_qty,
                    Product.is_active,
                ).where(Product.source == "excel_sync")
            )
            db_products = [dict(r) for r in db_products_result.mappings()]

            changes = normalize_diff(excel_rows, db_products)
            created = 0
            updated = 0
            log_entries = []

            for change in changes:
                try:
                    if change["action"] == "create":
                        data = change["data"]
                        category_id = await _resolve_category_slug(db, data.get("category_slug"))
                        brand_id = await _resolve_brand_slug(db, data.get("brand_slug"))

                        product = Product(
                            sku=data["sku"],
                            name=data["name"],
                            slug=data["slug"],
                            description=data.get("description"),
                            price=data["price"],
                            compare_at_price=data.get("compare_at_price"),
                            stock_qty=data["stock_qty"],
                            is_active=data.get("is_active", True),
                            images=data.get("images", []),
                            attributes=data.get("attributes"),
                            source="excel_sync",
                            category_id=category_id,
                            brand_id=brand_id,
                        )
                        db.add(product)
                        created += 1

                    elif change["action"] == "update":
                        data = change["data"]
                        result = await db.execute(select(Product).where(Product.id == data["id"]))
                        product = result.scalar_one_or_none()
                        if not product:
                            continue

                        for field in change["fields"]:
                            if field == "category_slug":
                                cat_id = await _resolve_category_slug(db, data.get(field))
                                if cat_id is not None:
                                    product.category_id = cat_id
                            elif field == "brand_slug":
                                brand_id = await _resolve_brand_slug(db, data.get(field))
                                if brand_id is not None:
                                    product.brand_id = brand_id
                            else:
                                setattr(product, field, data.get(field))

                        updated += 1

                    now = datetime.now(timezone.utc)
                    log_entries.append(SyncLog(
                        product_sku=change["sku"],
                        direction="excel_to_db",
                        changed_fields=change.get("fields"),
                        conflict=False,
                        meta={},
                    ))

                except Exception as e:
                    logger.error("Sync error for SKU %s: %s", change["sku"], e)
                    log_entries.append(SyncLog(
                        product_sku=change["sku"],
                        direction="excel_to_db",
                        changed_fields=change.get("fields"),
                        conflict=True,
                        meta={"error": str(e)},
                    ))

            db.add_all(log_entries)
            await db.commit()
            return {"created": created, "updated": updated, "errors": len(changes) - created - updated}

        except Exception as e:
            await db.rollback()
            logger.error("Sync task failed: %s", e)
            # Log the failure as a sync_log entry
            try:
                fail_log = SyncLog(
                    product_sku="SYNC_BATCH",
                    direction="excel_to_db",
                    conflict=True,
                    meta={"error": str(e)},
                )
                db.add(fail_log)
                await db.commit()
            except Exception:
                pass
            raise


async def sync_outbound_task(sku: str, stock_qty: int) -> bool:
    """Outbound sync: DB → Excel for a single SKU stock update.
    Run as a Temporal activity (tasks are wrapped in app/temporal/activities.py).
    """
    try:
        success = await update_excel_cell(sku, "stock_qty", stock_qty)
        now = datetime.now(timezone.utc)

        async with async_session_factory() as db:
            log = SyncLog(
                product_sku=sku,
                direction="db_to_excel",
                changed_fields=["stock_qty"],
                conflict=not success,
                meta={"success": success} if not success else None,
            )
            db.add(log)
            await db.commit()

        return success
    except Exception as e:
        logger.error("Outbound sync failed for SKU %s: %s", sku, e)
        async with async_session_factory() as db:
            log = SyncLog(
                product_sku=sku,
                direction="db_to_excel",
                changed_fields=["stock_qty"],
                conflict=True,
                meta={"error": str(e)},
            )
            db.add(log)
            await db.commit()
        return False


async def _resolve_category_slug(db: AsyncSession, slug: str | None) -> int | None:
    if not slug:
        return None
    result = await db.execute(
        select(Category.id).where(Category.slug == slug, Category.is_active == True)
    )
    cat = result.scalar_one_or_none()
    if cat:
        return cat
    result = await db.execute(
        select(Category.id).where(Category.name.ilike(slug.replace("-", " ")), Category.is_active == True)
    )
    cat = result.scalar_one_or_none()
    return cat


async def _resolve_brand_slug(db: AsyncSession, slug: str | None) -> int | None:
    if not slug:
        return None
    result = await db.execute(
        select(Brand.id).where(Brand.slug == slug, Brand.is_active == True)
    )
    brand = result.scalar_one_or_none()
    if brand:
        return brand
    result = await db.execute(
        select(Brand.id).where(Brand.name.ilike(slug.replace("-", " ")), Brand.is_active == True)
    )
    brand = result.scalar_one_or_none()
    return brand
