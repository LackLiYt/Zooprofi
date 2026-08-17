-- Zooprofi: Guest checkout
-- Allow ordering without an account. Guests are identified by an opaque
-- guest_token stored in a cookie; the app checks it server-side.

ALTER TABLE public.orders
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.orders
  ADD COLUMN guest_token TEXT;

CREATE INDEX idx_orders_guest_token ON public.orders(guest_token);

-- Guests may create orders without an account
CREATE POLICY "orders_insert_guest" ON public.orders
  FOR INSERT WITH CHECK (user_id IS NULL AND guest_token IS NOT NULL);

-- Guests may read orders by id; the app also requires the guest cookie token
CREATE POLICY "orders_select_guest" ON public.orders
  FOR SELECT USING (user_id IS NULL AND guest_token IS NOT NULL);

-- Guests may attach order items to their orders
CREATE POLICY "order_items_insert_guest" ON public.order_items
  FOR INSERT WITH CHECK (order_id IN (
    SELECT id FROM public.orders WHERE user_id IS NULL AND guest_token IS NOT NULL
  ));

CREATE POLICY "order_items_select_guest" ON public.order_items
  FOR SELECT USING (order_id IN (
    SELECT id FROM public.orders WHERE user_id IS NULL AND guest_token IS NOT NULL
  ));