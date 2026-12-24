-- Zooprofi: Personalized User Promotions & Atomic Stock Decrement
-- Strictly additive migration. Preserves existing catalog, orders, and checkout.

----------------------------
-- 1. Personalized promotion attributes on public.profiles
----------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS personal_promo_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS promo_tags TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_profiles_promo_tags_gin
  ON public.profiles USING GIN (promo_tags);

-- Harden profile update trigger:
--   - Users CAN toggle their own personal_promo_enabled, telegram_notifications_enabled, telegram_promo_opt_in
--   - Users CANNOT self-assign promo_tags or telegram_staff_alerts (staff / service_role only)
--   - Users CANNOT spoof phone verification or telegram identity fields
CREATE OR REPLACE FUNCTION public.protect_profile_phone_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin')
     OR coalesce(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.phone_verified_at IS DISTINCT FROM OLD.phone_verified_at
     OR NEW.phone_verified_via IS DISTINCT FROM OLD.phone_verified_via
     OR NEW.telegram_user_id IS DISTINCT FROM OLD.telegram_user_id
     OR NEW.telegram_username IS DISTINCT FROM OLD.telegram_username THEN
    RAISE EXCEPTION 'Phone verification fields can only be updated by the server'
      USING ERRCODE = '42501';
  END IF;

  IF (NEW.telegram_staff_alerts IS DISTINCT FROM OLD.telegram_staff_alerts
      OR NEW.promo_tags IS DISTINCT FROM OLD.promo_tags)
     AND NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only staff can change staff alerts or promotion tags'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.phone IS DISTINCT FROM OLD.phone THEN
    NEW.phone_verified_at := NULL;
    NEW.phone_verified_via := NULL;
  END IF;

  RETURN NEW;
END;
$$;

----------------------------
-- 2. Personalized targeting on public.promo_codes + tighten RLS
----------------------------
ALTER TABLE public.promo_codes
  ADD COLUMN IF NOT EXISTS is_personalized BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS target_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS target_tag TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT;

CREATE INDEX IF NOT EXISTS idx_promo_codes_target_user
  ON public.promo_codes(target_user_id)
  WHERE target_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_promo_codes_personalized_active
  ON public.promo_codes(is_personalized, is_active)
  WHERE is_active = true;

-- Replace overly permissive (is_active = true) policy so users cannot read other users' personal codes
DROP POLICY IF EXISTS promo_codes_select_public ON public.promo_codes;
CREATE POLICY promo_codes_select_public
  ON public.promo_codes
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND (
      (target_user_id IS NULL AND target_tag IS NULL AND is_personalized = false)
      OR target_user_id = (SELECT auth.uid())
      OR (
        target_tag IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.profiles p
          WHERE p.id = (SELECT auth.uid())
            AND p.personal_promo_enabled = true
            AND target_tag = ANY(p.promo_tags)
        )
      )
    )
  );

----------------------------
-- 3. Discount breakdown columns on public.orders
----------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS subtotal NUMERIC,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC NOT NULL DEFAULT 0;

----------------------------
-- 4. Atomic stock decrement helper (service_role only)
----------------------------
CREATE OR REPLACE FUNCTION public.decrement_product_stock_atomic(
  p_product_id BIGINT,
  p_qty        INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_next_qty INTEGER;
BEGIN
  IF NOT (
    current_user IN ('postgres', 'supabase_admin')
    OR coalesce(auth.role(), '') = 'service_role'
  ) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Invalid quantity' USING ERRCODE = '22023';
  END IF;

  UPDATE public.products
  SET stock_qty = stock_qty - p_qty
  WHERE id = p_product_id
    AND is_active = true
    AND stock_qty >= p_qty
  RETURNING stock_qty INTO v_next_qty;

  RETURN v_next_qty; -- NULL means insufficient stock or inactive product
END;
$$;

REVOKE ALL ON FUNCTION public.decrement_product_stock_atomic(BIGINT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decrement_product_stock_atomic(BIGINT, INTEGER) TO service_role;

----------------------------
-- 5. Atomic promo code usage increment helper (service_role only)
----------------------------
CREATE OR REPLACE FUNCTION public.claim_promo_code_use(p_promo_code_id BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_updated BIGINT;
BEGIN
  IF NOT (
    current_user IN ('postgres', 'supabase_admin')
    OR coalesce(auth.role(), '') = 'service_role'
  ) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.promo_codes
  SET used_count = used_count + 1
  WHERE id = p_promo_code_id
    AND is_active = true
    AND (max_uses IS NULL OR used_count < max_uses)
    AND (expires_at IS NULL OR expires_at > now())
  RETURNING id INTO v_updated;

  RETURN v_updated IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_promo_code_use(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_promo_code_use(BIGINT) TO service_role;
