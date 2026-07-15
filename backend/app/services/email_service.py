import asyncio
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates" / "email"

STATUS_LABELS = {
    "pending": "Очікує оплати",
    "confirmed": "Підтверджено",
    "processing": "В обробці",
    "shipped": "Відправлено",
    "delivered": "Доставлено",
    "cancelled": "Скасовано",
    "refunded": "Повернено",
}


def _load_template(name: str) -> str:
    path = TEMPLATES_DIR / name
    return path.read_text(encoding="utf-8")


def _render(template: str, **kwargs) -> str:
    for key, val in kwargs.items():
        template = template.replace(f"{{{key}}}", str(val))
    return template


def _build_item_row(name: str, qty: int, price: float, currency: str) -> str:
    total = round(price * qty, 2)
    return (
        f"<tr>"
        f"<td style='padding: 8px; border-bottom: 1px solid #eee;'>{name}</td>"
        f"<td style='padding: 8px; border-bottom: 1px solid #eee; text-align: center;'>{qty}</td>"
        f"<td style='padding: 8px; border-bottom: 1px solid #eee; text-align: right;'>{price} {currency}</td>"
        f"<td style='padding: 8px; border-bottom: 1px solid #eee; text-align: right;'>{total} {currency}</td>"
        f"</tr>"
    )


async def send_email(to: str, subject: str, html: str):
    if not settings.smtp_host:
        logger.warning("SMTP not configured, skipping email to %s", to)
        return

    msg = MIMEMultipart("alternative")
    msg["From"] = f"{settings.smtp_from_name} <{settings.smtp_from_email}>"
    msg["To"] = to
    msg["Subject"] = subject
    msg.attach(MIMEText(html, "html", "utf-8"))

    loop = asyncio.get_event_loop()

    def _send():
        try:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
                server.starttls()
                server.login(settings.smtp_user, settings.smtp_password)
                server.sendmail(settings.smtp_from_email, [to], msg.as_string())
            logger.info("Email sent to %s: %s", to, subject)
        except Exception as e:
            logger.error("Failed to send email to %s: %s", to, e)

    await loop.run_in_executor(None, _send)


async def send_order_confirmation(
    to: str,
    order_id: str,
    total: float,
    currency: str,
    created_at: str,
    items: list[dict],
    order_url: str,
):
    template = _load_template("order_confirmation.html")
    items_html = (
        "<tr><th style='padding: 8px; text-align: left; border-bottom: 2px solid #ddd;'>Товар</th>"
        "<th style='padding: 8px; text-align: center; border-bottom: 2px solid #ddd;'>К-сть</th>"
        "<th style='padding: 8px; text-align: right; border-bottom: 2px solid #ddd;'>Ціна</th>"
        "<th style='padding: 8px; text-align: right; border-bottom: 2px solid #ddd;'>Сума</th></tr>"
        + "".join(
            _build_item_row(i["name"], i["qty"], i["price"], currency)
            for i in items
        )
    )
    html = _render(
        template,
        ORDER_ID=order_id,
        TOTAL=total,
        CURRENCY=currency,
        DATE=created_at,
        ITEMS=items_html,
        ORDER_URL=order_url,
    )
    await send_email(to, f"Замовлення #{order_id} створено — Zooprofi", html)


async def send_payment_confirmation(
    to: str,
    order_id: str,
    total: float,
    currency: str,
    order_url: str,
):
    template = _load_template("payment_confirmed.html")
    html = _render(
        template,
        ORDER_ID=order_id,
        TOTAL=total,
        CURRENCY=currency,
        ORDER_URL=order_url,
    )
    await send_email(to, f"Оплата замовлення #{order_id} підтверджена — Zooprofi", html)


async def send_order_status_update(
    to: str,
    order_id: str,
    status: str,
    order_url: str,
):
    template = _load_template("order_status.html")
    label = STATUS_LABELS.get(status, status)
    html = _render(
        template,
        ORDER_ID=order_id,
        STATUS=label,
        ORDER_URL=order_url,
    )
    await send_email(to, f"Статус замовлення #{order_id} змінено — Zooprofi", html)
