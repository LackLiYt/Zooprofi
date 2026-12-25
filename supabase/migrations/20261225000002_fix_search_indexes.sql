-- Zooprofi: Align GIN indexes with search_products() predicates to avoid full-table scans.
CREATE INDEX IF NOT EXISTS idx_products_search_vector_gin
  ON public.products USING gin (search_vector)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_products_name_lower_trgm
  ON public.products USING gin (lower(name) gin_trgm_ops)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_products_sku_lower_trgm
  ON public.products USING gin (lower(sku) gin_trgm_ops)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_brands_name_lower_trgm
  ON public.brands USING gin (lower(name) gin_trgm_ops);
