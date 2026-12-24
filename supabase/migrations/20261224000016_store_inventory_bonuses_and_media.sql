-- Phase 3: store_inventory (multi-store stock), bonus_transactions (append-only loyalty ledger),
-- product_images (SEO gallery + backfill), orders.guest_token_hash, and carts(user_id) unique index.
-- Strictly additive & backwards-compatible.

--------------------------------------------------------------------
-- 1. public.store_inventory (stock per store location)
--------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_inventory (
  location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0 AND reserved_qty <= qty),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (location_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_store_inventory_product
  ON public.store_inventory (product_id);

DROP TRIGGER IF EXISTS trg_store_inventory_updated_at ON public.store_inventory;
CREATE TRIGGER trg_store_inventory_updated_at
  BEFORE UPDATE ON public.store_inventory
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.store_inventory ENABLE ROW LEVEL SECURITY;

CREATE POLICY store_inventory_select_anon ON public.store_inventory
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.locations l
      WHERE l.id = store_inventory.location_id AND l.is_active = true
    )
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = store_inventory.product_id AND p.is_active = true
    )
  );
CREATE POLICY store_inventory_select_auth ON public.store_inventory
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_staff())
    OR (
      EXISTS (
        SELECT 1 FROM public.locations l
        WHERE l.id = store_inventory.location_id AND l.is_active = true
      )
      AND EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = store_inventory.product_id AND p.is_active = true
      )
    )
  );
CREATE POLICY store_inventory_insert_staff ON public.store_inventory
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY store_inventory_update_staff ON public.store_inventory
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY store_inventory_delete_staff ON public.store_inventory
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

--------------------------------------------------------------------
-- 2. public.bonus_transactions (append-only loyalty ledger)
--------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bonus_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  tx_type TEXT NOT NULL
    CHECK (tx_type = ANY (ARRAY['earn'::text, 'spend'::text, 'expire'::text, 'adjust'::text])),
  amount NUMERIC(10,2) NOT NULL CHECK (amount <> 0),
  description TEXT,
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bonus_transactions_user_created
  ON public.bonus_transactions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bonus_transactions_order
  ON public.bonus_transactions (order_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bonus_transactions_created_by
  ON public.bonus_transactions (created_by)
  WHERE created_by IS NOT NULL;

ALTER TABLE public.bonus_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY bonus_transactions_select ON public.bonus_transactions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY bonus_transactions_insert_staff ON public.bonus_transactions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

-- SECURITY INVOKER so caller RLS applies strictly
CREATE OR REPLACE FUNCTION public.get_user_bonus_balance(p_user_id UUID)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT GREATEST(
    0::numeric,
    COALESCE(
      SUM(bt.amount),
      0::numeric
    )
  )
  FROM public.bonus_transactions bt
  WHERE bt.user_id = p_user_id
    AND (bt.expires_at IS NULL OR bt.expires_at > now());
$$;

REVOKE ALL ON FUNCTION public.get_user_bonus_balance(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_bonus_balance(UUID) TO authenticated, service_role;

--------------------------------------------------------------------
-- 3. public.product_images (SEO gallery + backfill from products.images)
--------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_images (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  alt_text TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_images_product_sort
  ON public.product_images (product_id, sort_order);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_images_product_url_unique
  ON public.product_images (product_id, url);

ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY product_images_select_anon ON public.product_images
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_images.product_id AND p.is_active = true
    )
  );
CREATE POLICY product_images_select_auth ON public.product_images
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_images.product_id AND p.is_active = true
    )
  );
CREATE POLICY product_images_insert_staff ON public.product_images
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY product_images_update_staff ON public.product_images
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY product_images_delete_staff ON public.product_images
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- Backfill existing products.images URLs without removing the array column
INSERT INTO public.product_images (product_id, url, alt_text, sort_order, is_primary)
SELECT
  p.id,
  u.url,
  p.name,
  (u.ord - 1)::integer,
  (u.ord = 1)
FROM public.products p
CROSS JOIN LATERAL unnest(coalesce(p.images, '{}'::text[])) WITH ORDINALITY AS u(url, ord)
WHERE u.url IS NOT NULL AND btrim(u.url) <> ''
ON CONFLICT (product_id, url) DO NOTHING;

--------------------------------------------------------------------
-- 4. public.orders.guest_token_hash (expand seam for hashed guest tokens)
--------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS guest_token_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_guest_token_hash
  ON public.orders (guest_token_hash)
  WHERE guest_token_hash IS NOT NULL;

UPDATE public.orders
SET guest_token_hash = encode(sha256(convert_to(guest_token, 'UTF8')), 'hex')
WHERE guest_token IS NOT NULL AND guest_token_hash IS NULL;

--------------------------------------------------------------------
-- 5. Deduplicate & enforce unique user_id on public.carts for safe upsert sync
--------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_carts_user;
CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_user_unique
  ON public.carts (user_id)
  WHERE user_id IS NOT NULL;
