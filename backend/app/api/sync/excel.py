import logging
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import PlainTextResponse
from sqlalchemy import func, select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.dependencies import require_admin
from app.models.sync import SyncLog, WebhookSubscription
from app.models.user import Profile
from app.schemas.sync import (
    SyncLogListResult,
    SyncLogResponse,
    SyncStatusResponse,
    SyncTriggerResponse,
    WebhookSubscriptionResponse,
)
from app.services.sync_service import (
    create_webhook_subscription,
    delete_webhook_subscription,
    get_excel_rows,
    renew_webhook_subscription,
)
from app.temporal.client import start_inbound_sync, start_outbound_sync

logger = logging.getLogger(__name__)
router = APIRouter()


# ── Webhook receiver (Microsoft Graph) ─────────────────────────────

@router.post("/webhook", include_in_schema=False)
async def graph_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    query_params = dict(request.query_params)
    validation_token = query_params.get("validationToken")

    if validation_token:
        return PlainTextResponse(validation_token)

    body = await request.json()
    client_state = body.get("clientState", "")
    if client_state != settings.webhook_secret:
        logger.warning("Invalid webhook clientState")
        return {"status": "ignored"}

    for entry in body.get("value", []):
        resource = entry.get("resource", "")
        lifecycle = entry.get("lifecycleEvent", "")

        if lifecycle == "reauthorizationRequired":
            sub_id = entry.get("subscriptionId")
            if sub_id:
                try:
                    await renew_webhook_subscription(sub_id)
                    result = await db.execute(
                        select(WebhookSubscription).where(
                            WebhookSubscription.subscription_id == sub_id
                        )
                    )
                    sub = result.scalar_one_or_none()
                    if sub:
                        sub.is_active = True
                        await db.flush()
                except Exception as e:
                    logger.error("Failed to reauthorize webhook %s: %s", sub_id, e)
            continue

        logger.info("Excel file changed: %s", resource)
        # Trigger durable inbound sync via Temporal; dedupe if one is already running
        try:
            await start_inbound_sync()
        except Exception as e:
            logger.warning("Inbound sync not started: %s", e)

    await db.commit()
    return {"status": "ok"}


# ── Triggers ───────────────────────────────────────────────────────

@router.post("/inbound", response_model=SyncTriggerResponse)
async def trigger_inbound_sync(
    admin: Profile = Depends(require_admin),
):
    try:
        workflow_id = await start_inbound_sync()
        return SyncTriggerResponse(
            success=True,
            task_id=workflow_id,
            message="Inbound sync started",
        )
    except Exception as e:
        logger.error("Failed to start inbound sync: %s", e)
        return SyncTriggerResponse(
            success=False,
            message=str(e),
        )


@router.post("/outbound/{sku}", response_model=SyncTriggerResponse)
async def trigger_outbound_sync(
    sku: str,
    stock_qty: int,
    admin: Profile = Depends(require_admin),
):
    try:
        workflow_id = await start_outbound_sync(sku, stock_qty)
        return SyncTriggerResponse(
            success=True,
            task_id=workflow_id,
            message="Stock update queued for Excel",
        )
    except Exception as e:
        logger.error("Failed to start outbound sync for %s: %s", sku, e)
        return SyncTriggerResponse(
            success=False,
            message=str(e),
        )


# ── Logs ───────────────────────────────────────────────────────────

@router.get("/logs", response_model=SyncLogListResult)
async def get_sync_logs(
    limit: int = 50,
    offset: int = 0,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    total_result = await db.execute(select(func.count(SyncLog.id)))
    total = total_result.scalar() or 0

    result = await db.execute(
        select(SyncLog).order_by(desc(SyncLog.synced_at)).offset(offset).limit(limit)
    )
    logs = result.scalars().all()

    return SyncLogListResult(
        logs=[SyncLogResponse(
            id=log.id,
            product_sku=log.product_sku,
            direction=log.direction,
            changed_fields=log.changed_fields,
            conflict=log.conflict,
            meta=log.meta,
            synced_at=log.synced_at,
        ) for log in logs],
        total=total,
    )


@router.get("/status", response_model=SyncStatusResponse)
async def get_sync_status(
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    last_sync_result = await db.execute(
        select(SyncLog.synced_at).order_by(desc(SyncLog.synced_at)).limit(1)
    )
    last_sync = last_sync_result.scalar_one_or_none()

    recent_count_result = await db.execute(
        select(func.count(SyncLog.id)).where(
            SyncLog.synced_at >= datetime.now(UTC).timestamp() - 86400
        )
    )
    recent_count = recent_count_result.scalar() or 0

    conflicts_result = await db.execute(
        select(func.count(SyncLog.id)).where(SyncLog.conflict == True)
    )
    conflicts = conflicts_result.scalar() or 0

    webhook_result = await db.execute(
        select(WebhookSubscription).where(
            WebhookSubscription.is_active == True
        ).order_by(desc(WebhookSubscription.expires_at)).limit(1)
    )
    webhook = webhook_result.scalar_one_or_none()

    return SyncStatusResponse(
        last_sync=last_sync,
        last_sync_logs_count=recent_count,
        webhook_active=webhook is not None,
        webhook_expires_at=webhook.expires_at if webhook else None,
        pending_conflicts=conflicts,
    )


# ── Webhook subscriptions management ──────────────────────────────

@router.get("/subscriptions", response_model=list[WebhookSubscriptionResponse])
async def list_subscriptions(
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(WebhookSubscription).order_by(desc(WebhookSubscription.created_at))
    )
    subs = result.scalars().all()
    return [
        WebhookSubscriptionResponse(
            id=s.id,
            subscription_id=s.subscription_id,
            resource=s.resource,
            expires_at=s.expires_at,
            is_active=s.is_active,
        )
        for s in subs
    ]


@router.post("/subscriptions", response_model=dict)
async def create_subscription(
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    try:
        result = await create_webhook_subscription()
        sub = WebhookSubscription(
            subscription_id=result["id"],
            resource=result.get("resource", ""),
            expires_at=datetime.fromisoformat(result["expirationDateTime"].replace("Z", "+00:00")),
            is_active=True,
        )
        db.add(sub)
        await db.flush()
        return {"success": True, "subscription_id": result["id"]}
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.delete("/subscriptions/{subscription_id}", response_model=dict)
async def delete_subscription(
    subscription_id: str,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    try:
        await delete_webhook_subscription(subscription_id)
        result = await db.execute(
            select(WebhookSubscription).where(
                WebhookSubscription.subscription_id == subscription_id
            )
        )
        sub = result.scalar_one_or_none()
        if sub:
            sub.is_active = False
            await db.flush()
        return {"success": True}
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.post("/subscriptions/{subscription_id}/renew", response_model=dict)
async def renew_subscription(
    subscription_id: str,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    try:
        result = await renew_webhook_subscription(subscription_id)
        result_db = await db.execute(
            select(WebhookSubscription).where(
                WebhookSubscription.subscription_id == subscription_id
            )
        )
        sub = result_db.scalar_one_or_none()
        if sub:
            sub.expires_at = datetime.fromisoformat(
                result["expirationDateTime"].replace("Z", "+00:00")
            )
            sub.is_active = True
            await db.flush()
        return {"success": True}
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))
