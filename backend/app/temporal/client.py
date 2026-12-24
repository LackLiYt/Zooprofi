from uuid import uuid4

from temporalio.client import Client

from app.config import settings
from app.temporal.workflows import OutboundSyncInput, SyncInboundWorkflow, SyncOutboundWorkflow

_client: Client | None = None


async def get_client() -> Client:
    global _client
    if _client is None:
        _client = await Client.connect(settings.temporal_host)
    return _client


async def start_inbound_sync() -> str:
    """Start the inbound sync workflow. Fixed ID dedupes concurrent runs."""
    client = await get_client()
    handle = await client.start_workflow(
        SyncInboundWorkflow.run,
        id="sync-inbound",
        task_queue=settings.temporal_task_queue,
    )
    return handle.id


async def start_outbound_sync(sku: str, stock_qty: int) -> str:
    client = await get_client()
    handle = await client.start_workflow(
        SyncOutboundWorkflow.run,
        OutboundSyncInput(sku=sku, stock_qty=stock_qty),
        id=f"sync-outbound-{sku}-{uuid4()}",
        task_queue=settings.temporal_task_queue,
    )
    return handle.id
