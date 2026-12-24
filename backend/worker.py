import asyncio

from temporalio.client import Client
from temporalio.worker import Worker

from app.config import settings
from app.temporal.activities import sync_inbound_activity, sync_outbound_activity
from app.temporal.workflows import SyncInboundWorkflow, SyncOutboundWorkflow


async def main():
    client = await Client.connect(settings.temporal_host)
    worker = Worker(
        client,
        task_queue=settings.temporal_task_queue,
        workflows=[SyncInboundWorkflow, SyncOutboundWorkflow],
        activities=[sync_inbound_activity, sync_outbound_activity],
    )
    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
