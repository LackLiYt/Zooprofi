-- Zooprofi: Track viewed products per user

CREATE TABLE public.product_views (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  viewed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

CREATE INDEX idx_product_views_user_time ON public.product_views(user_id, viewed_at DESC);

ALTER TABLE public.product_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY "product_views_own" ON public.product_views
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "product_views_staff" ON public.product_views
  FOR SELECT USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));