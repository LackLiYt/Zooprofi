-- Zooprofi: Customer order management (cancel + edit details)
-- RLS has no UPDATE policy for order owners, so mutation goes through
-- SECURITY DEFINER functions that validate ownership and status.

CREATE OR REPLACE FUNCTION public.cancel_order(p_order_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_status  public.order_status;
BEGIN
  SELECT user_id, status INTO v_user_id, v_status
  FROM public.orders
  WHERE id = p_order_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found';
  END IF;
  IF v_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  IF v_status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'cannot_cancel';
  END IF;

  UPDATE public.orders SET status = 'cancelled' WHERE id = p_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_order_details(
  p_order_id UUID,
  p_shipping_address JSONB,
  p_notes TEXT
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_status  public.order_status;
BEGIN
  SELECT user_id, status INTO v_user_id, v_status
  FROM public.orders
  WHERE id = p_order_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found';
  END IF;
  IF v_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  IF v_status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'cannot_edit';
  END IF;

  UPDATE public.orders
  SET shipping_address = p_shipping_address, notes = p_notes
  WHERE id = p_order_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cancel_order(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.update_order_details(uuid, jsonb, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.cancel_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_order_details(uuid, jsonb, text) TO authenticated;