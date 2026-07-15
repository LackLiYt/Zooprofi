from datetime import datetime

from pydantic import BaseModel


class SyncLogResponse(BaseModel):
    id: int
    product_sku: str
    direction: str
    changed_fields: list[str] | None = None
    conflict: bool
    meta: dict | None = None
    synced_at: datetime


class SyncLogListResult(BaseModel):
    logs: list[SyncLogResponse]
    total: int


class SyncTriggerResponse(BaseModel):
    success: bool
    task_id: str | None = None
    message: str


class WebhookSubscriptionResponse(BaseModel):
    id: int
    subscription_id: str
    resource: str
    expires_at: datetime
    is_active: bool


class SyncStatusResponse(BaseModel):
    last_sync: datetime | None = None
    last_sync_logs_count: int = 0
    webhook_active: bool = False
    webhook_expires_at: datetime | None = None
    pending_conflicts: int = 0
