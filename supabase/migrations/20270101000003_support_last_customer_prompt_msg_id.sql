ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS last_customer_prompt_message_id BIGINT;
