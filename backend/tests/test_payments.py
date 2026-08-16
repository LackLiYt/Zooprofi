import pytest
from sqlalchemy import select

from app.services.payment_service import (
    _create_signature,
    wayforpay_verify_webhook_signature,
)


@pytest.fixture
def payment_secret(monkeypatch):
    secret = "test-wayforpay-secret"
    monkeypatch.setattr(
        "app.services.payment_service.settings.wayforpay_secret_key", secret
    )
    return secret


def test_create_signature_with_list(payment_secret):
    # WayForPay signature build: skip empty/None, flatten lists, join with ";"
    data = {
        "merchantAccount": "merchant123",
        "orderReference": "order-0001",
        "amount": 100.5,
        "currency": "UAH",
        "productName": ["Dog Food", "Cat Food"],
    }
    sig = _create_signature(data, payment_secret)

    # Recompute expected message manually
    message = ";".join(["merchant123", "order-0001", "100.5", "UAH", "Dog Food", "Cat Food"])
    import hashlib
    import hmac

    expected = hmac.new(payment_secret.encode(), message.encode(), hashlib.md5).hexdigest()
    assert sig == expected


def test_create_signature_ignores_empty_values(payment_secret):
    data = {
        "merchantAccount": "merchant123",
        "orderReference": "order-0001",
        "amount": 100.5,
        "currency": "",
        "phone": None,
    }
    sig = _create_signature(data, payment_secret)
    message = ";".join(["merchant123", "order-0001", "100.5"])
    import hashlib
    import hmac

    expected = hmac.new(payment_secret.encode(), message.encode(), hashlib.md5).hexdigest()
    assert sig == expected


def test_webhook_signature_verification_valid(payment_secret):
    payload = {
        "merchantAccount": "merchant123",
        "orderReference": "order-0001",
        "amount": 100.5,
        "currency": "UAH",
        "authCode": "",
        "cardPan": "",
        "transactionStatus": "Approved",
        "reasonCode": "1100",
    }
    data_for_sig = {
        "merchantAccount": payload["merchantAccount"],
        "orderReference": payload["orderReference"],
        "amount": payload["amount"],
        "currency": payload["currency"],
        "authCode": payload["authCode"],
        "cardPan": payload["cardPan"],
        "transactionStatus": payload["transactionStatus"],
        "reasonCode": payload["reasonCode"],
    }
    payload["merchantSignature"] = _create_signature(data_for_sig, payment_secret)

    assert wayforpay_verify_webhook_signature(payload) is True


def test_webhook_signature_verification_invalid(payment_secret):
    payload = {
        "merchantAccount": "merchant123",
        "orderReference": "order-0001",
        "amount": 100.5,
        "currency": "UAH",
        "authCode": "",
        "cardPan": "",
        "transactionStatus": "Approved",
        "reasonCode": "1100",
        "merchantSignature": "00000000000000000000000000000000",
    }
    assert wayforpay_verify_webhook_signature(payload) is False