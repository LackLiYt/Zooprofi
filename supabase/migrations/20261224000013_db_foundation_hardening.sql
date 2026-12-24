-- Phase 1 DB Foundation Hardening (Expand & Contract, strictly backwards-compatible)
-- 1. Preserve financial & audit history on user deletion (ON DELETE SET NULL)
-- 2. Add profiles.updated_at trigger and additive extension seams (categories.sort_order,
--    locations.working_hours/is_pickup_available, products.variant_group_key,
--    orders.pickup_location_id/delivery_fee/tracking_number/payment_method)
-- 3. Drop 5 redundant indexes & add 8 covering FK indexes
-- 4. Unify RLS policies: 0 auth_rls_initplan, 0 multiple_permissive_policies,
--    explicit TO anon / TO authenticated, WITH CHECK on all writes, append-only admin_audit_log

--------------------------------------------------------------------
-- 1. History preservation & profiles.updated_at
--------------------------------------------------------------------
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_user_id_fkey,
  ADD CONSTRAINT orders_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.admin_audit_log
  ALTER COLUMN actor_id DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS admin_audit_log_actor_id_fkey,
  ADD CONSTRAINT admin_audit_log_actor_id_fkey
    FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

--------------------------------------------------------------------
-- 2. Additive future-proof extension seams
--------------------------------------------------------------------
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.locations
  ADD COLUMN IF NOT EXISTS working_hours JSONB,
  ADD COLUMN IF NOT EXISTS is_pickup_available BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS variant_group_key TEXT;

CREATE INDEX IF NOT EXISTS idx_products_variant_group
  ON public.products (variant_group_key)
  WHERE variant_group_key IS NOT NULL;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS pickup_location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tracking_number TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_delivery_fee_nonneg,
  ADD CONSTRAINT orders_delivery_fee_nonneg CHECK (delivery_fee >= 0);

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_payment_method_chk,
  ADD CONSTRAINT orders_payment_method_chk CHECK (
    payment_method IS NULL OR payment_method = ANY (
      ARRAY['cod'::text, 'online_wayforpay'::text, 'online_liqpay'::text, 'online_fondy'::text, 'online_stripe'::text]
    )
  );

CREATE INDEX IF NOT EXISTS idx_orders_pickup_location
  ON public.orders (pickup_location_id)
  WHERE pickup_location_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_tracking_number
  ON public.orders (tracking_number)
  WHERE tracking_number IS NOT NULL;

--------------------------------------------------------------------
-- 3. Index cleanup & missing FK covering indexes
--------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_brands_slug;
DROP INDEX IF EXISTS public.idx_categories_slug;
DROP INDEX IF EXISTS public.idx_products_sku;
DROP INDEX IF EXISTS public.idx_products_slug;
DROP INDEX IF EXISTS public.idx_cart_items_cart;

CREATE INDEX IF NOT EXISTS idx_addresses_user_id ON public.addresses (user_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_product_id ON public.cart_items (product_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items (product_id);
CREATE INDEX IF NOT EXISTS idx_product_views_product_id ON public.product_views (product_id);
CREATE INDEX IF NOT EXISTS idx_promo_code_usages_order_id ON public.promo_code_usages (order_id);
CREATE INDEX IF NOT EXISTS idx_promo_code_usages_user_id ON public.promo_code_usages (user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON public.reviews (user_id);
CREATE INDEX IF NOT EXISTS idx_wishlist_items_product_id ON public.wishlist_items (product_id);

--------------------------------------------------------------------
-- 4. RLS normalization (0 auth_rls_initplan, 0 multiple_permissive_policies)
--------------------------------------------------------------------

-- public.addresses
DROP POLICY IF EXISTS addresses_own ON public.addresses;
DROP POLICY IF EXISTS addresses_staff ON public.addresses;
CREATE POLICY addresses_select ON public.addresses
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY addresses_insert ON public.addresses
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY addresses_update ON public.addresses
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()))
  WITH CHECK (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY addresses_delete ON public.addresses
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));

-- public.admin_audit_log (append-only: staff SELECT + INSERT, no UPDATE/DELETE)
DROP POLICY IF EXISTS admin_audit_log_staff ON public.admin_audit_log;
CREATE POLICY admin_audit_log_select_staff ON public.admin_audit_log
  FOR SELECT TO authenticated
  USING ((SELECT private.is_staff()));
CREATE POLICY admin_audit_log_insert_staff ON public.admin_audit_log
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

-- public.alembic_version (legacy Python migration table — staff read-only)
DROP POLICY IF EXISTS alembic_version_staff ON public.alembic_version;
CREATE POLICY alembic_version_select_staff ON public.alembic_version
  FOR SELECT TO authenticated
  USING ((SELECT private.is_staff()));

-- public.brands
DROP POLICY IF EXISTS brands_select_public ON public.brands;
DROP POLICY IF EXISTS brands_write_staff ON public.brands;
DROP POLICY IF EXISTS brands_write_staff_update ON public.brands;
DROP POLICY IF EXISTS brands_write_staff_delete ON public.brands;
CREATE POLICY brands_select_anon ON public.brands
  FOR SELECT TO anon
  USING (is_active = true);
CREATE POLICY brands_select_auth ON public.brands
  FOR SELECT TO authenticated
  USING (is_active = true OR (SELECT private.is_staff()));
CREATE POLICY brands_insert_staff ON public.brands
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY brands_update_staff ON public.brands
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY brands_delete_staff ON public.brands
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.categories
DROP POLICY IF EXISTS categories_select_public ON public.categories;
DROP POLICY IF EXISTS categories_write_staff ON public.categories;
DROP POLICY IF EXISTS categories_write_staff_update ON public.categories;
DROP POLICY IF EXISTS categories_write_staff_delete ON public.categories;
CREATE POLICY categories_select_anon ON public.categories
  FOR SELECT TO anon
  USING (is_active = true);
CREATE POLICY categories_select_auth ON public.categories
  FOR SELECT TO authenticated
  USING (is_active = true OR (SELECT private.is_staff()));
CREATE POLICY categories_insert_staff ON public.categories
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY categories_update_staff ON public.categories
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY categories_delete_staff ON public.categories
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.products
DROP POLICY IF EXISTS products_select_public ON public.products;
DROP POLICY IF EXISTS products_write_staff ON public.products;
DROP POLICY IF EXISTS products_write_staff_update ON public.products;
DROP POLICY IF EXISTS products_write_staff_delete ON public.products;
CREATE POLICY products_select_anon ON public.products
  FOR SELECT TO anon
  USING (is_active = true);
CREATE POLICY products_select_auth ON public.products
  FOR SELECT TO authenticated
  USING (is_active = true OR (SELECT private.is_staff()));
CREATE POLICY products_insert_staff ON public.products
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY products_update_staff ON public.products
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY products_delete_staff ON public.products
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.locations
DROP POLICY IF EXISTS locations_public_read ON public.locations;
DROP POLICY IF EXISTS locations_admin_all ON public.locations;
CREATE POLICY locations_select_anon ON public.locations
  FOR SELECT TO anon
  USING (is_active = true);
CREATE POLICY locations_select_auth ON public.locations
  FOR SELECT TO authenticated
  USING (is_active = true OR (SELECT private.is_staff()));
CREATE POLICY locations_insert_staff ON public.locations
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY locations_update_staff ON public.locations
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY locations_delete_staff ON public.locations
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.carts
DROP POLICY IF EXISTS carts_own ON public.carts;
DROP POLICY IF EXISTS carts_staff ON public.carts;
CREATE POLICY carts_select ON public.carts
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY carts_insert_own ON public.carts
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY carts_update_own ON public.carts
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY carts_delete_own ON public.carts
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- public.cart_items
DROP POLICY IF EXISTS cart_items_own ON public.cart_items;
DROP POLICY IF EXISTS cart_items_staff ON public.cart_items;
CREATE POLICY cart_items_select ON public.cart_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.user_id = (SELECT auth.uid())
    )
    OR (SELECT private.is_staff())
  );
CREATE POLICY cart_items_insert_own ON public.cart_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY cart_items_update_own ON public.cart_items
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY cart_items_delete_own ON public.cart_items
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_items.cart_id AND c.user_id = (SELECT auth.uid())
    )
  );

-- public.pets
DROP POLICY IF EXISTS pets_own ON public.pets;
DROP POLICY IF EXISTS pets_staff ON public.pets;
CREATE POLICY pets_select ON public.pets
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY pets_insert_own ON public.pets
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY pets_update_own ON public.pets
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY pets_delete_own ON public.pets
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- public.product_views
DROP POLICY IF EXISTS product_views_own ON public.product_views;
DROP POLICY IF EXISTS product_views_staff ON public.product_views;
CREATE POLICY product_views_select ON public.product_views
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY product_views_insert_own ON public.product_views
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY product_views_update_own ON public.product_views
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY product_views_delete_own ON public.product_views
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- public.wishlist_items
DROP POLICY IF EXISTS wishlist_items_own ON public.wishlist_items;
DROP POLICY IF EXISTS wishlist_items_staff ON public.wishlist_items;
CREATE POLICY wishlist_items_select ON public.wishlist_items
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY wishlist_items_insert ON public.wishlist_items
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY wishlist_items_update ON public.wishlist_items
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()))
  WITH CHECK (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY wishlist_items_delete ON public.wishlist_items
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));

-- public.orders
DROP POLICY IF EXISTS orders_own ON public.orders;
DROP POLICY IF EXISTS orders_staff ON public.orders;
CREATE POLICY orders_select ON public.orders
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY orders_insert_staff ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY orders_update_staff ON public.orders
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY orders_delete_staff ON public.orders
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.order_items
DROP POLICY IF EXISTS order_items_own ON public.order_items;
DROP POLICY IF EXISTS order_items_staff ON public.order_items;
CREATE POLICY order_items_select ON public.order_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.user_id = (SELECT auth.uid())
    )
    OR (SELECT private.is_staff())
  );
CREATE POLICY order_items_insert_staff ON public.order_items
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY order_items_update_staff ON public.order_items
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY order_items_delete_staff ON public.order_items
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.profiles (protect_profile_phone_verification trigger guards role/progress/pet_tier/promo_tags/verified fields)
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
DROP POLICY IF EXISTS profiles_select_admin ON public.profiles;
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
DROP POLICY IF EXISTS profiles_update_role_admin ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY profiles_update ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT private.is_admin()))
  WITH CHECK (id = (SELECT auth.uid()) OR (SELECT private.is_admin()));

-- public.promo_codes
DROP POLICY IF EXISTS promo_codes_select_public ON public.promo_codes;
DROP POLICY IF EXISTS promo_codes_staff ON public.promo_codes;
CREATE POLICY promo_codes_select_anon ON public.promo_codes
  FOR SELECT TO anon
  USING (
    is_active = true
    AND target_user_id IS NULL
    AND target_tag IS NULL
    AND is_personalized = false
  );
CREATE POLICY promo_codes_select_auth ON public.promo_codes
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_staff())
    OR (
      is_active = true
      AND (
        (target_user_id IS NULL AND target_tag IS NULL AND is_personalized = false)
        OR target_user_id = (SELECT auth.uid())
        OR (
          target_tag IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.personal_promo_enabled = true
              AND promo_codes.target_tag = ANY (p.promo_tags)
          )
        )
      )
    )
  );
CREATE POLICY promo_codes_insert_staff ON public.promo_codes
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY promo_codes_update_staff ON public.promo_codes
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY promo_codes_delete_staff ON public.promo_codes
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.promo_code_usages
DROP POLICY IF EXISTS promo_usages_own ON public.promo_code_usages;
DROP POLICY IF EXISTS promo_usages_staff ON public.promo_code_usages;
CREATE POLICY promo_code_usages_select ON public.promo_code_usages
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY promo_code_usages_insert_staff ON public.promo_code_usages
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY promo_code_usages_update_staff ON public.promo_code_usages
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY promo_code_usages_delete_staff ON public.promo_code_usages
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.promotions
DROP POLICY IF EXISTS promotions_select_public ON public.promotions;
DROP POLICY IF EXISTS promotions_write_staff ON public.promotions;
CREATE POLICY promotions_select_anon ON public.promotions
  FOR SELECT TO anon
  USING (status = 'active');
CREATE POLICY promotions_select_auth ON public.promotions
  FOR SELECT TO authenticated
  USING (status = 'active' OR (SELECT private.is_staff()));
CREATE POLICY promotions_insert_staff ON public.promotions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY promotions_update_staff ON public.promotions
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY promotions_delete_staff ON public.promotions
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.promotion_rules
DROP POLICY IF EXISTS promotion_rules_select_public ON public.promotion_rules;
DROP POLICY IF EXISTS promotion_rules_write_staff ON public.promotion_rules;
CREATE POLICY promotion_rules_select_anon ON public.promotion_rules
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.promotions pr
      WHERE pr.id = promotion_rules.promotion_id AND pr.status = 'active'
    )
  );
CREATE POLICY promotion_rules_select_auth ON public.promotion_rules
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1 FROM public.promotions pr
      WHERE pr.id = promotion_rules.promotion_id AND pr.status = 'active'
    )
  );
CREATE POLICY promotion_rules_insert_staff ON public.promotion_rules
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY promotion_rules_update_staff ON public.promotion_rules
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY promotion_rules_delete_staff ON public.promotion_rules
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.reviews (writes go through authenticated /api/reviews; staff manages moderation)
DROP POLICY IF EXISTS reviews_select_public ON public.reviews;
DROP POLICY IF EXISTS reviews_staff ON public.reviews;
CREATE POLICY reviews_select_anon ON public.reviews
  FOR SELECT TO anon
  USING (is_approved = true);
CREATE POLICY reviews_select_auth ON public.reviews
  FOR SELECT TO authenticated
  USING (is_approved = true OR user_id = (SELECT auth.uid()) OR (SELECT private.is_staff()));
CREATE POLICY reviews_insert_staff ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY reviews_update_staff ON public.reviews
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY reviews_delete_staff ON public.reviews
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

-- public.sync_log
DROP POLICY IF EXISTS sync_log_staff ON public.sync_log;
CREATE POLICY sync_log_staff ON public.sync_log
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

-- public.webhook_subscriptions
DROP POLICY IF EXISTS webhook_subscriptions_staff ON public.webhook_subscriptions;
CREATE POLICY webhook_subscriptions_staff ON public.webhook_subscriptions
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
