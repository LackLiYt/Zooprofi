import asyncio
import logging
from datetime import UTC, datetime, timedelta

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

# ── Graph API Auth ──────────────────────────────────────────────────

_graph_token: str | None = None
_graph_token_expires: datetime | None = None
_token_lock = asyncio.Lock()


async def _get_graph_token() -> str:
    global _graph_token, _graph_token_expires

    if _graph_token and _graph_token_expires and _graph_token_expires > datetime.now(UTC):
        return _graph_token

    async with _token_lock:
        if _graph_token and _graph_token_expires and _graph_token_expires > datetime.now(UTC):
            return _graph_token

        data = {
            "client_id": settings.azure_client_id,
            "client_secret": settings.azure_client_secret,
            "scope": "https://graph.microsoft.com/.default",
            "grant_type": "client_credentials",
        }

        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"https://login.microsoftonline.com/{settings.azure_tenant_id}/oauth2/v2.0/token",
                data=data,
                timeout=30,
            )
            resp.raise_for_status()
            result = resp.json()

        _graph_token = result["access_token"]
        _graph_token_expires = datetime.now(UTC) + timedelta(seconds=result.get("expires_in", 3600) - 60)
        return _graph_token


async def _graph_headers() -> dict:
    token = await _get_graph_token()
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }


# ── Excel rows helpers ─────────────────────────────────────────────

async def get_excel_rows() -> list[dict]:
    """Read all rows from the Excel table via Graph workbook API."""
    headers = await _graph_headers()
    url = (
        f"https://graph.microsoft.com/v1.0/sites/{settings.onedrive_site_id}"
        f"/drives/{settings.onedrive_drive_id}/items/{settings.onedrive_item_id}"
        f"/workbook/tables/{settings.onedrive_table_name}/rows"
    )

    async with httpx.AsyncClient() as client:
        resp = await client.get(url, headers=headers, timeout=30)
        resp.raise_for_status()
        data = resp.json()

    header_result = await _get_table_headers()
    header_names = header_result["names"]
    header_types = header_result.get("types", [None] * len(header_names))

    rows = []
    for row in data.get("value", []):
        values = row.get("values", [[]])[0]
        row_index = row.get("index", 0)
        item = {"_row_index": row_index}
        for i, name in enumerate(header_names):
            if i < len(values):
                item[name] = _cast_value(values[i], header_types[i] if i < len(header_types) else None)
            else:
                item[name] = None
        rows.append(item)
    return rows


async def _get_table_headers() -> dict:
    """Get column names and types from the Excel table."""
    headers = await _graph_headers()
    url = (
        f"https://graph.microsoft.com/v1.0/sites/{settings.onedrive_site_id}"
        f"/drives/{settings.onedrive_drive_id}/items/{settings.onedrive_item_id}"
        f"/workbook/tables/{settings.onedrive_table_name}/columns"
    )

    async with httpx.AsyncClient() as client:
        resp = await client.get(url, headers=headers, timeout=30)
        resp.raise_for_status()
        data = resp.json()

    names = []
    types = []
    for col in data.get("value", []):
        names.append(col.get("name", ""))
        types.append(col.get("type"))

    return {"names": names, "types": types}


def _cast_value(value, col_type: str | None = None):
    if value is None:
        return None
    if col_type == "Number":
        try:
            if isinstance(value, str):
                value = value.replace(",", ".")
            return float(value)
        except (ValueError, TypeError):
            return value
    if col_type in ("Boolean",):
        if isinstance(value, str):
            return value.lower() in ("true", "yes", "1")
        return bool(value)
    return str(value)


def _row_to_product(row: dict) -> dict:
    """Normalize an Excel row into a product dict matching the DB schema."""
    product = {
        "sku": str(row.get("sku", "")).strip(),
        "name": str(row.get("name", "")).strip(),
        "description": str(row.get("description", "")).strip() if row.get("description") else None,
        "price": float(row.get("price", 0)),
        "compare_at_price": float(row["compare_at_price"]) if row.get("compare_at_price") else None,
        "stock_qty": int(row.get("stock_qty", 0)),
        "is_active": bool(row.get("is_active", True)),
        "images": _parse_image_urls(row.get("image_urls")),
        "attributes": _parse_json_field(row.get("attributes")),
        "source": "excel_sync",
        "_row_index": row.get("_row_index", 0),
        "category_slug": str(row.get("category", "")).strip().lower().replace(" ", "-") if row.get("category") else None,
        "brand_slug": str(row.get("brand", "")).strip().lower().replace(" ", "-") if row.get("brand") else None,
        "_excel_updated_at": row.get("updated_at"),
    }

    slug = product["sku"].lower().replace(" ", "-").replace("_", "-")
    product["slug"] = slug

    if product["name"]:
        product["slug"] = product["name"].lower().replace(" ", "-").replace("_", "-")[:100]
        while product["slug"].endswith("-"):
            product["slug"] = product["slug"][:-1]

    return product


def _parse_image_urls(value) -> list[str]:
    if not value:
        return []
    if isinstance(value, list):
        return [str(v) for v in value]
    return [v.strip() for v in str(value).split(",") if v.strip()]


def _parse_json_field(value) -> dict | None:
    if not value:
        return None
    import json
    if isinstance(value, dict):
        return value
    try:
        return json.loads(str(value))
    except (json.JSONDecodeError, TypeError):
        return {"raw": str(value)}


async def update_excel_cell(sku: str, column: str, value):
    """Update a single cell in the Excel table by looking up the SKU row."""
    rows = await get_excel_rows()
    target_row = None
    for row in rows:
        if str(row.get("sku", "")).strip() == sku:
            target_row = row
            break

    if target_row is None:
        raise ValueError(f"SKU {sku} not found in Excel")

    headers = await _graph_headers()
    col_names = await _get_table_header_names()

    col_index = col_names.index(column) if column in col_names else -1
    if col_index == -1:
        raise ValueError(f"Column {column} not found in Excel table")

    row_index = target_row["_row_index"]
    patch_url = (
        f"https://graph.microsoft.com/v1.0/sites/{settings.onedrive_site_id}"
        f"/drives/{settings.onedrive_drive_id}/items/{settings.onedrive_item_id}"
        f"/workbook/tables/{settings.onedrive_table_name}/rows/{row_index}"
    )

    patch_body = {
        "values": [[None] * len(col_names)],
    }
    patch_body["values"][0][col_index] = value

    async with httpx.AsyncClient() as client:
        resp = await client.patch(patch_url, headers=headers, json=patch_body, timeout=30)
        if resp.status_code == 200:
            logger.info("Updated Excel cell %s=%s for SKU %s", column, value, sku)
            return True
        logger.warning("Excel update failed: %s %s", resp.status_code, resp.text)
        return False


async def _get_table_header_names() -> list[str]:
    headers = await _get_table_headers()
    return headers["names"]


# ── Webhook subscription management ────────────────────────────────

async def create_webhook_subscription() -> dict:
    """Subscribe to file change notifications from Microsoft Graph."""
    headers = await _graph_headers()
    expires = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    notification_url = f"{settings.site_url}/api/sync/webhook"

    body = {
        "changeType": "updated",
        "notificationUrl": notification_url,
        "resource": f"/sites/{settings.onedrive_site_id}/drives/{settings.onedrive_drive_id}/items/{settings.onedrive_item_id}",
        "expirationDateTime": expires,
        "clientState": settings.webhook_secret,
    }

    async with httpx.AsyncClient() as client:
        resp = await client.post(
            "https://graph.microsoft.com/v1.0/subscriptions",
            headers=headers,
            json=body,
            timeout=30,
        )
        if resp.status_code in (200, 201):
            result = resp.json()
            logger.info("Webhook subscription created: %s", result.get("id"))
            return result

        logger.error("Failed to create webhook: %s %s", resp.status_code, resp.text)
        raise RuntimeError(f"Webhook creation failed: {resp.text}")


async def renew_webhook_subscription(subscription_id: str) -> dict:
    """Renew an expiring webhook subscription."""
    headers = await _graph_headers()
    expires = (datetime.now(UTC) + timedelta(days=2)).isoformat()

    body = {"expirationDateTime": expires}

    async with httpx.AsyncClient() as client:
        resp = await client.patch(
            f"https://graph.microsoft.com/v1.0/subscriptions/{subscription_id}",
            headers=headers,
            json=body,
            timeout=30,
        )
        if resp.status_code in (200, 201):
            result = resp.json()
            logger.info("Webhook subscription renewed: %s", subscription_id)
            return result

        logger.error("Failed to renew webhook: %s %s", resp.status_code, resp.text)
        raise RuntimeError(f"Webhook renewal failed: {resp.text}")


async def delete_webhook_subscription(subscription_id: str):
    headers = await _graph_headers()
    async with httpx.AsyncClient() as client:
        resp = await client.delete(
            f"https://graph.microsoft.com/v1.0/subscriptions/{subscription_id}",
            headers=headers,
            timeout=30,
        )
        logger.info("Webhook subscription deleted: %s (status %s)", subscription_id, resp.status_code)


# ── Sync logic (called by Celery tasks) ────────────────────────────

def normalize_diff(excel_rows: list[dict], db_products: dict) -> list[dict]:
    """Compare Excel rows with DB products and return changes."""
    changes = []
    db_by_sku = {p["sku"]: p for p in db_products}

    for row in excel_rows:
        product = _row_to_product(row)
        sku = product["sku"]
        if not sku:
            continue

        existing = db_by_sku.get(sku)
        if existing is None:
            changes.append({"action": "create", "sku": sku, "data": product, "fields": list(product.keys())})
            continue

        changed_fields = []
        for field in ("name", "description", "price", "compare_at_price", "stock_qty", "is_active"):
            new_val = product.get(field)
            old_val = existing.get(field)
            if new_val != old_val:
                changed_fields.append(field)

        if changed_fields:
            product["id"] = existing["id"]
            changes.append({
                "action": "update",
                "sku": sku,
                "data": product,
                "fields": changed_fields,
            })

    return changes
