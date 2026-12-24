from temporalio import activity

from tasks.sync_tasks import sync_inbound_task, sync_outbound_task


@activity.defn
async def sync_inbound_activity() -> dict[str, int]:
    """Excel → DB product sync. Logic lives in tasks/sync_tasks.py."""
    return await sync_inbound_task()


@activity.defn
async def sync_outbound_activity(sku: str, stock_qty: int) -> bool:
    """DB → Excel stock update for a single SKU."""
    return await sync_outbound_task(sku, stock_qty)
