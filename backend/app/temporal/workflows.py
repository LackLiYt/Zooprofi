from dataclasses import dataclass
from datetime import timedelta

from temporalio import workflow
from temporalio.common import RetryPolicy

INBOUND_ACTIVITY = "sync_inbound_activity"
OUTBOUND_ACTIVITY = "sync_outbound_activity"

RETRY_POLICY = RetryPolicy(
    initial_interval=timedelta(seconds=5),
    backoff_coefficient=2.0,
    maximum_interval=timedelta(minutes=5),
    maximum_attempts=5,
)


@dataclass
class OutboundSyncInput:
    sku: str
    stock_qty: int


@workflow.defn
class SyncInboundWorkflow:
    @workflow.run
    async def run(self) -> dict[str, int]:
        return await workflow.execute_activity(
            INBOUND_ACTIVITY,
            start_to_close_timeout=timedelta(minutes=15),
            retry_policy=RETRY_POLICY,
        )


@workflow.defn
class SyncOutboundWorkflow:
    @workflow.run
    async def run(self, input: OutboundSyncInput) -> bool:
        return await workflow.execute_activity(
            OUTBOUND_ACTIVITY,
            args=[input.sku, input.stock_qty],
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RETRY_POLICY,
        )
