-- Homepage Reviews curation: allow staff to feature approved reviews on /
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS show_on_home BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_reviews_show_on_home
  ON public.reviews (created_at DESC)
  WHERE is_approved = true AND show_on_home = true;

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

  IF TG_OP = 'INSERT' THEN
    NEW.is_verified_purchase := false;
    NEW.show_on_home := false;
    NEW.admin_reply := NULL;
    NEW.admin_reply_at := NULL;
    NEW.admin_replied_by := NULL;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.is_approved = false AND NEW.is_approved = true THEN
      RAISE EXCEPTION 'Cannot self-approve rejected review' USING ERRCODE = '42501';
    END IF;
    IF NEW.is_verified_purchase IS DISTINCT FROM OLD.is_verified_purchase
       OR NEW.show_on_home IS DISTINCT FROM OLD.show_on_home
       OR NEW.admin_reply IS DISTINCT FROM OLD.admin_reply
       OR NEW.admin_reply_at IS DISTINCT FROM OLD.admin_reply_at
       OR NEW.admin_replied_by IS DISTINCT FROM OLD.admin_replied_by THEN
      RAISE EXCEPTION 'Moderation fields can only be updated by staff' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.rating < 1 OR NEW.rating > 5 THEN
    RAISE EXCEPTION 'Invalid rating' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_review_moderation() FROM PUBLIC, anon, authenticated;
