-- Phase 1 Reviews Enhancement:
-- pros/cons, verified purchase badge, official Zooprofi reply, helpful votes table

ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS pros TEXT,
  ADD COLUMN IF NOT EXISTS cons TEXT,
  ADD COLUMN IF NOT EXISTS is_verified_purchase BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS admin_reply TEXT,
  ADD COLUMN IF NOT EXISTS admin_reply_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS admin_replied_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_reviews_admin_replied_by
  ON public.reviews (admin_replied_by)
  WHERE admin_replied_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reviews_product_approved_created
  ON public.reviews (product_id, created_at DESC)
  WHERE is_approved = true;

-- Harden moderation trigger: non-staff cannot spoof verified purchase or official replies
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
    NEW.admin_reply := NULL;
    NEW.admin_reply_at := NULL;
    NEW.admin_replied_by := NULL;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.is_approved = false AND NEW.is_approved = true THEN
      RAISE EXCEPTION 'Cannot self-approve rejected review' USING ERRCODE = '42501';
    END IF;
    IF NEW.is_verified_purchase IS DISTINCT FROM OLD.is_verified_purchase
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

-- Helpful votes table (1 vote per user per review)
CREATE TABLE IF NOT EXISTS public.review_votes (
  review_id BIGINT NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (review_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_review_votes_user_id
  ON public.review_votes (user_id);

ALTER TABLE public.review_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY review_votes_select_anon ON public.review_votes
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.reviews r
      WHERE r.id = review_votes.review_id AND r.is_approved = true
    )
  );
CREATE POLICY review_votes_select_auth ON public.review_votes
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_staff())
    OR user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.reviews r
      WHERE r.id = review_votes.review_id AND r.is_approved = true
    )
  );
CREATE POLICY review_votes_insert_own ON public.review_votes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.reviews r
      WHERE r.id = review_votes.review_id AND r.is_approved = true
    )
  );
CREATE POLICY review_votes_delete_own ON public.review_votes
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));
