from pydantic import BaseModel


class CreatePaymentRequest(BaseModel):
    order_id: str
    amount: float
    currency: str = "UAH"
    description: str
    customer_email: str
    customer_phone: str | None = None
    redirect_url: str
    webhook_url: str


class CreatePaymentResponse(BaseModel):
    success: bool
    payment_url: str | None = None
    payment_id: str | None = None
    error: str | None = None


class PaymentWebhookPayload(BaseModel):
    merchantAccount: str
    orderReference: str
    merchantSignature: str
    amount: float
    currency: str
    transactionStatus: str
    reason: str | None = None
    reasonCode: str | None = None
    transactionId: str | None = None
