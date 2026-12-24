-- Zooprofi: Enable Telegram promo notifications by default (users can opt out anytime)
ALTER TABLE public.profiles
  ALTER COLUMN telegram_promo_opt_in SET DEFAULT true;

UPDATE public.profiles
SET telegram_promo_opt_in = true
WHERE telegram_promo_opt_in = false;
