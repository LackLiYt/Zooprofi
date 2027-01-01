ALTER TABLE public.notification_log
  ADD COLUMN IF NOT EXISTS telegram_message_id BIGINT;

CREATE INDEX IF NOT EXISTS idx_notification_log_order_tg_msg
  ON public.notification_log (order_id, event_type)
  WHERE telegram_message_id IS NOT NULL;
