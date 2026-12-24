-- Site Audit Part 1: RLS Hardening, private.is_admin(), Profile/Pet/Review Triggers

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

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

  IF NEW.progress IS DISTINCT FROM OLD.progress
     OR NEW.pet_tier IS DISTINCT FROM OLD.pet_tier THEN
    RAISE EXCEPTION 'Loyalty fields can only be updated by the server'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT (SELECT private.is_admin()) OR OLD.id IS NOT DISTINCT FROM (SELECT auth.uid()) THEN
      RAISE EXCEPTION 'Only an admin can change another user role'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF (NEW.telegram_staff_alerts IS DISTINCT FROM OLD.telegram_staff_alerts
      OR NEW.promo_tags IS DISTINCT FROM OLD.promo_tags)
     AND NOT (SELECT private.is_staff()) THEN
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

DROP POLICY IF EXISTS profiles_select_admin ON public.profiles;
CREATE POLICY profiles_select_admin ON public.profiles
  FOR SELECT TO authenticated
  USING ((SELECT private.is_staff()));

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS profiles_update_role_admin ON public.profiles;
CREATE POLICY profiles_update_role_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

CREATE OR REPLACE FUNCTION public.promote_pet_owner_on_pet_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles
  SET
    role = CASE WHEN role = 'customer' THEN 'pet_owner' ELSE role END,
    pet_tier = COALESCE(pet_tier, 'Novice')
  WHERE id = NEW.user_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.promote_pet_owner_on_pet_insert() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_pets_promote_pet_owner ON public.pets;
CREATE TRIGGER trg_pets_promote_pet_owner
  AFTER INSERT ON public.pets
  FOR EACH ROW
  EXECUTE FUNCTION public.promote_pet_owner_on_pet_insert();

DROP POLICY IF EXISTS locations_admin_all ON public.locations;
CREATE POLICY locations_admin_all ON public.locations
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

DROP POLICY IF EXISTS orders_select_guest ON public.orders;
DROP POLICY IF EXISTS orders_insert_guest ON public.orders;
DROP POLICY IF EXISTS orders_insert_own ON public.orders;
DROP POLICY IF EXISTS order_items_select_guest ON public.order_items;
DROP POLICY IF EXISTS order_items_insert_guest ON public.order_items;
DROP POLICY IF EXISTS order_items_insert_own ON public.order_items;

DROP POLICY IF EXISTS orders_own ON public.orders;
CREATE POLICY orders_own ON public.orders
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS orders_staff ON public.orders;
CREATE POLICY orders_staff ON public.orders
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

DROP POLICY IF EXISTS order_items_own ON public.order_items;
CREATE POLICY order_items_own ON public.order_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = order_items.order_id
        AND o.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS order_items_staff ON public.order_items;
CREATE POLICY order_items_staff ON public.order_items
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

DROP POLICY IF EXISTS reviews_insert_own ON public.reviews;
DROP POLICY IF EXISTS reviews_update_own ON public.reviews;
DROP POLICY IF EXISTS reviews_delete_own ON public.reviews;

CREATE OR REPLACE FUNCTION public.protect_review_moderation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin')
     OR coalesce(auth.role(), '') = 'service_role'
     OR (SELECT private.is_staff()) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_approved = false AND NEW.is_approved = true THEN
    RAISE EXCEPTION 'Cannot self-approve rejected review' USING ERRCODE = '42501';
  END IF;

  IF NEW.rating < 1 OR NEW.rating > 5 THEN
    RAISE EXCEPTION 'Invalid rating' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reviews_protect_moderation ON public.reviews;
CREATE TRIGGER trg_reviews_protect_moderation
  BEFORE INSERT OR UPDATE ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_review_moderation();
