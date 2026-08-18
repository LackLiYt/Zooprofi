ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS customer_email text,
  ADD COLUMN IF NOT EXISTS customer_phone text;

UPDATE public.orders
SET
  customer_name = shipping_address->>'full_name',
  customer_email = shipping_address->>'email',
  customer_phone = shipping_address->>'phone'
WHERE customer_email IS NULL
  AND shipping_address IS NOT NULL
  AND shipping_address ? 'email';