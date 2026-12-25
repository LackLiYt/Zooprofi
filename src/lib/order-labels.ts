export const statusLabels: Record<string, string> = {
  pending: 'Очікує підтвердження',
  confirmed: 'Підтверджено',
  processing: 'В обробці',
  shipped: 'Відправлено',
  delivered: 'Доставлено',
  cancelled: 'Скасовано',
  refunded: 'Повернено',
}

export const statusVariants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  pending: 'secondary',
  confirmed: 'outline',
  processing: 'default',
  shipped: 'default',
  delivered: 'default',
  cancelled: 'destructive',
  refunded: 'outline',
}

export const paymentLabels: Record<string, string> = {
  pending: 'Очікує оплати',
  paid: 'Оплачено',
  failed: 'Помилка',
  refunded: 'Повернено',
}

export const paymentMethodLabels: Record<string, string> = {
  cod: 'Оплата при отриманні',
  online_wayforpay: 'Карткою онлайн (WayForPay)',
  online_liqpay: 'Карткою онлайн (LiqPay)',
  online_fondy: 'Карткою онлайн (Fondy)',
  online_stripe: 'Карткою онлайн (Stripe)',
}

export const speciesLabels: Record<string, string> = {
  cat: 'Кіт',
  dog: 'Собака',
  other: 'Інше',
}

export const orderSourceLabels: Record<string, string> = {
  web: 'Сайт',
  admin: 'Адмінка',
  telegram_bot: 'Telegram-бот',
  system: 'Система',
}

export const notificationEventLabels: Record<string, string> = {
  order_created: 'Нове замовлення',
  order_status_changed: 'Зміна статусу замовлення',
  admin_new_order: 'Нове замовлення (адмін)',
  admin_order_cancelled: 'Скасування замовлення (адмін)',
  admin_order_updated: 'Зміна деталей замовлення (адмін)',
  admin_low_stock: 'Низький залишок товару',
  promo_broadcast: 'Акційна пропозиція',
  personal_promo_granted: 'Нова персональна акція / бонус',
  support_escalation: 'Звернення в техпідтримку (потрібен менеджер)',
  support_user_message: 'Нове повідомлення у техпідтримці',
}

export const notificationStatusLabels: Record<string, string> = {
  pending: 'В черзі',
  sending: 'Надсилається',
  sent: 'Надіслано',
  failed: 'Помилка',
  skipped: 'Пропущено',
}