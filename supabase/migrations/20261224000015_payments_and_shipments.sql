-- Phase 2B: idempotent payment_transactions ledger & order_shipments (TTN / delivery tracking)
-- Strictly additive & backwards-compatible.

--------------------------------------------------------------------
-- 1. public.payment_transactions (server/service_role writes, staff SELECT only)
--------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL
    CHECK (provider = ANY (ARRAY['wayforpay'::text, 'liqpay'::text, 'fondy'::text, 'stripe'::text, 'cod'::text])),
  external_id TEXT,
  idempotency_key TEXT UNIQUE,
  amount NUMERIC NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'UAH',
  status TEXT NOT NULL
    CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'settled'::text, 'declined'::text, 'expired'::text, 'refunded'::text])),
  reason_code TEXT,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_order_created
  ON public.payment_transactions (order_id, created_at DESC);

ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY payment_transactions_select_staff ON public.payment_transactions
  FOR SELECT TO authenticated
  USING ((SELECT private.is_staff()));

--------------------------------------------------------------------
-- 2. public.order_shipments (owner/staff SELECT, staff INSERT/UPDATE/DELETE)
--------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_shipments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  carrier TEXT NOT NULL
    CHECK (carrier = ANY (ARRAY['nova_poshta'::text, 'pickup'::text, 'courier'::text, 'ukrposhta'::text])),
  tracking_number TEXT,
  city_ref TEXT,
  warehouse_ref TEXT,
  pickup_location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  delivery_fee NUMERIC NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  status TEXT NOT NULL DEFAULT 'preparing'
    CHECK (status = ANY (ARRAY['preparing'::text, 'ready_for_pickup'::text, 'in_transit'::text, 'delivered'::text, 'returned'::text, 'cancelled'::text])),
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_shipments_order_created
  ON public.order_shipments (order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_shipments_tracking
  ON public.order_shipments (tracking_number)
  WHERE tracking_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_order_shipments_pickup_location
  ON public.order_shipments (pickup_location_id)
  WHERE pickup_location_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_order_shipments_updated_at ON public.order_shipments;
CREATE TRIGGER trg_order_shipments_updated_at
  BEFORE UPDATE ON public.order_shipments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.order_shipments ENABLE ROW LEVEL SECURITY;

CREATE POLICY order_shipments_select ON public.order_shipments
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_shipments.order_id AND o.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY order_shipments_insert_staff ON public.order_shipments
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY order_shipments_update_staff ON public.order_shipments
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

CREATE POLICY order_shipments_delete_staff ON public.order_shipments
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));
