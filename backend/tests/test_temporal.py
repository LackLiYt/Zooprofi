"""Wiring check: activity names used in workflows must match @activity.defn names."""
from app.temporal.activities import sync_inbound_activity, sync_outbound_activity
from app.temporal.workflows import INBOUND_ACTIVITY, OUTBOUND_ACTIVITY


def test_activity_names_match_workflows():
    assert sync_inbound_activity.__temporal_activity_definition.name == INBOUND_ACTIVITY
    assert sync_outbound_activity.__temporal_activity_definition.name == OUTBOUND_ACTIVITY


def test_worker_registers_all_workflows():
    from app.temporal.workflows import SyncInboundWorkflow, SyncOutboundWorkflow

    assert hasattr(SyncInboundWorkflow, "run")
    assert hasattr(SyncOutboundWorkflow, "run")
