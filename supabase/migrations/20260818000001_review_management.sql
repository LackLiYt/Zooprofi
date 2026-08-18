-- Zooprofi: reviews management (own edit/delete, author name, edited marker)

ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS author_name TEXT;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS is_edited BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DROP POLICY IF EXISTS "reviews_update_own" ON public.reviews;
CREATE POLICY "reviews_update_own" ON public.reviews
  FOR UPDATE USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "reviews_delete_own" ON public.reviews;
CREATE POLICY "reviews_delete_own" ON public.reviews
  FOR DELETE USING (user_id = auth.uid());

UPDATE public.reviews r
SET author_name = p.full_name
FROM public.profiles p
WHERE r.user_id = p.id AND r.author_name IS NULL;