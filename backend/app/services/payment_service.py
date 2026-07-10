import hashlib
import hmac
import time

import httpx

from app.config import settings


def _create_signature(data: dict, secret: str) -> str:
    parts = []
    for value in data.values():
        if isinstance(value, list):
            parts.extend(str(v) for v in value if v)
        elif value is not None and value != "":
            parts.append(str(value))

    message = ";".join(parts)
    return hmac.new(secret.encode(), message.encode(), hashlib.md5).hexdigest()


async def wayforpay_create_payment(
    order_id: str,
    amount: float,
    currency: str,
    description: str,
    customer_email: str,
    customer_phone: str | None = None,
    redirect_url: str | None = None,
    webhook_url: str | None = None,
) -> dict:
    merchant = settings.wayforpay_merchant_account
    secret = settings.wayforpay_secret_key

    if not merchant or not secret:
        return {"success": False, "error": "WayForPay not configured"}

    order_data = {
        "merchantAccount": merchant,
        "merchantDomainName": settings.site_url,
        "orderReference": order_id,
        "orderDate": int(time.time()),
        "amount": amount,
        "currency": currency,
        "productName": [description],
        "productPrice": [amount],
        "productCount": [1],
        "clientEmail": customer_email,
        "clientPhone": customer_phone or "",
        "returnUrl": redirect_url or f"{settings.site_url}/orders/{order_id}",
        "serviceUrl": webhook_url or f"{settings.site_url}/api/payments/webhook",
        "language": "UA",
    }

    signature = _create_signature(order_data, secret)
    payload = {**order_data, "merchantSignature": signature}

    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://api.wayforpay.com/api",
            json=payload,
            timeout=30,
        )
        result = response.json()

    reason_code = result.get("reasonCode", "")
    if reason_code == "1100" or result.get("reason") == "OK":
        return {
            "success": True,
            "paymentUrl": result.get("invoiceUrl") or result.get("paymentUrl"),
            "paymentId": result.get("invoiceUid", order_id),
        }

    return {"success": False, "error": result.get("reason", "Payment creation failed")}


async def wayforpay_verify_payment(
    order_id: str,
    payment_id: str,
) -> dict:
    merchant = settings.wayforpay_merchant_account
    secret = settings.wayforpay_secret_key

    if not merchant or not secret:
        return {"success": False, "paid": False, "paymentId": payment_id}

    request_data = {
        "merchantAccount": merchant,
        "orderReference": order_id,
        "apiVersion": 2,
    }

    signature = _create_signature(request_data, secret)

    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://api.wayforpay.com/api",
            json={
                **request_data,
                "merchantSignature": signature,
                "transactionType": "CHECK_STATUS",
            },
            timeout=30,
        )
        result = response.json()

    status = result.get("transactionStatus", "")
    paid = status in ("Approved", "Settled")

    return {
        "success": result.get("reasonCode") == "1100",
        "paid": paid,
        "paymentId": result.get("transactionId", payment_id),
    }


def wayforpay_verify_webhook_signature(payload: dict) -> bool:
    secret = settings.wayforpay_secret_key
    if not secret:
        return False

    received_sig = payload.get("merchantSignature", "")
    data_for_sig = {
        "merchantAccount": payload.get("merchantAccount"),
        "orderReference": payload.get("orderReference"),
        "amount": payload.get("amount"),
        "currency": payload.get("currency"),
        "authCode": payload.get("authCode", ""),
        "cardPan": payload.get("cardPan", ""),
        "transactionStatus": payload.get("transactionStatus"),
        "reasonCode": payload.get("reasonCode"),
    }

    expected_sig = _create_signature(data_for_sig, secret)
    return hmac.compare_digest(expected_sig, received_sig)
