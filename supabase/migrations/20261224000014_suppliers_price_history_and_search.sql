-- Phase 2: suppliers directory, append-only price_history ledger, and ranked search_products RPC
-- Strictly additive & backwards-compatible (keeps products.supplier_name intact).

--------------------------------------------------------------------
-- 1. public.suppliers directory + additive FK links
--------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.suppliers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  default_markup_pct NUMERIC(5,2)
    CHECK (default_markup_pct IS NULL OR (default_markup_pct >= 0 AND default_markup_pct <= 500)),
  contact_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_suppliers_updated_at ON public.suppliers;
CREATE TRIGGER trg_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY suppliers_select_staff ON public.suppliers
  FOR SELECT TO authenticated
  USING ((SELECT private.is_staff()));
CREATE POLICY suppliers_insert_staff ON public.suppliers
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY suppliers_update_staff ON public.suppliers
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));
CREATE POLICY suppliers_delete_staff ON public.suppliers
  FOR DELETE TO authenticated
  USING ((SELECT private.is_staff()));

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS supplier_id BIGINT REFERENCES public.suppliers(id) ON DELETE SET NULL;

ALTER TABLE public.import_batches
  ADD COLUMN IF NOT EXISTS supplier_id BIGINT REFERENCES public.suppliers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_products_supplier_id
  ON public.products (supplier_id)
  WHERE supplier_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_import_batches_supplier_id
  ON public.import_batches (supplier_id)
  WHERE supplier_id IS NOT NULL;

-- Backfill existing distinct non-empty supplier_name values cleanly
INSERT INTO public.suppliers (name, code)
SELECT DISTINCT
  btrim(p.supplier_name) AS name,
  upper(regexp_replace(btrim(p.supplier_name), '\s+', '_', 'g')) AS code
FROM public.products p
WHERE p.supplier_name IS NOT NULL AND btrim(p.supplier_name) <> ''
ON CONFLICT (code) DO NOTHING;

UPDATE public.products p
SET supplier_id = s.id
FROM public.suppliers s
WHERE p.supplier_id IS NULL
  AND p.supplier_name IS NOT NULL
  AND btrim(p.supplier_name) <> ''
  AND s.code = upper(regexp_replace(btrim(p.supplier_name), '\s+', '_', 'g'));

--------------------------------------------------------------------
-- 2. Append-only public.price_history + automatic trigger on products
--------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.price_history (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  old_price NUMERIC,
  new_price NUMERIC NOT NULL,
  old_base_price NUMERIC,
  new_base_price NUMERIC,
  old_compare_at_price NUMERIC,
  new_compare_at_price NUMERIC,
  reason TEXT NOT NULL DEFAULT 'manual'
    CHECK (reason = ANY (ARRAY['manual'::text, 'import'::text, 'promotion'::text, 'rollback'::text, 'sync'::text, 'system'::text])),
  source_batch_id UUID REFERENCES public.import_batches(id) ON DELETE SET NULL,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_price_history_product_created
  ON public.price_history (product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_price_history_source_batch
  ON public.price_history (source_batch_id)
  WHERE source_batch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_price_history_changed_by
  ON public.price_history (changed_by)
  WHERE changed_by IS NOT NULL;

ALTER TABLE public.price_history ENABLE ROW LEVEL SECURITY;

-- Append-only staff-only RLS (no UPDATE/DELETE policies)
CREATE POLICY price_history_select_staff ON public.price_history
  FOR SELECT TO authenticated
  USING ((SELECT private.is_staff()));
CREATE POLICY price_history_insert_staff ON public.price_history
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_staff()));

CREATE OR REPLACE FUNCTION public.record_product_price_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw_reason TEXT;
  v_reason TEXT;
  v_raw_batch TEXT;
  v_batch_id UUID;
BEGIN
  IF NEW.price IS NOT DISTINCT FROM OLD.price
     AND NEW.base_price IS NOT DISTINCT FROM OLD.base_price
     AND NEW.compare_at_price IS NOT DISTINCT FROM OLD.compare_at_price THEN
    RETURN NEW;
  END IF;

  v_raw_reason := nullif(btrim(coalesce(current_setting('app.price_change_reason', true), '')), '');
  IF v_raw_reason IN ('manual', 'import', 'promotion', 'rollback', 'sync', 'system') THEN
    v_reason := v_raw_reason;
  ELSIF NEW.active_promotion_id IS DISTINCT FROM OLD.active_promotion_id THEN
    v_reason := 'promotion';
  ELSE
    v_reason := 'manual';
  END IF;

  v_raw_batch := nullif(btrim(coalesce(current_setting('app.price_change_batch_id', true), '')), '');
  IF v_raw_batch IS NOT NULL
     AND v_raw_batch ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_batch_id := v_raw_batch::uuid;
  END IF;

  INSERT INTO public.price_history (
    product_id,
    old_price,
    new_price,
    old_base_price,
    new_base_price,
    old_compare_at_price,
    new_compare_at_price,
    reason,
    source_batch_id,
    changed_by
  ) VALUES (
    NEW.id,
    OLD.price,
    NEW.price,
    OLD.base_price,
    NEW.base_price,
    OLD.compare_at_price,
    NEW.compare_at_price,
    v_reason,
    v_batch_id,
    auth.uid()
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.record_product_price_history() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_products_record_price_history ON public.products;
CREATE TRIGGER trg_products_record_price_history
  AFTER UPDATE OF price, base_price, compare_at_price ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.record_product_price_history();

--------------------------------------------------------------------
-- 3. Upgrade search_vector (include barcode) & ranked search_products RPC
--------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.products_search_vector_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('simple', coalesce(NEW.name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(NEW.description, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(NEW.sku, '')), 'C') ||
    setweight(to_tsvector('simple', coalesce(NEW.barcode, '')), 'C');
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.products_search_vector_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_products_search_vector ON public.products;
CREATE TRIGGER trg_products_search_vector
  BEFORE INSERT OR UPDATE OF name, description, sku, barcode ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.products_search_vector_update();

-- Recompute existing search_vector values with barcode included
UPDATE public.products
SET search_vector =
  setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
  setweight(to_tsvector('simple', coalesce(description, '')), 'B') ||
  setweight(to_tsvector('simple', coalesce(sku, '')), 'C') ||
  setweight(to_tsvector('simple', coalesce(barcode, '')), 'C');

-- SECURITY INVOKER so caller RLS applies strictly; no SECURITY DEFINER exposure
CREATE OR REPLACE FUNCTION public.search_products(
  p_query TEXT,
  p_category_slug TEXT DEFAULT NULL,
  p_brand_slug TEXT DEFAULT NULL,
  p_pet_type TEXT DEFAULT NULL,
  p_on_sale BOOLEAN DEFAULT false,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (id BIGINT, total_count BIGINT)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  WITH params AS (
    SELECT
      left(btrim(coalesce(p_query, '')), 120) AS q,
      replace(replace(replace(left(btrim(coalesce(p_query, '')), 120), '\', '\\'), '%', '\%'), '_', '\_') AS q_like,
      greatest(1, least(200, coalesce(p_limit, 20))) AS lim,
      greatest(0, least(100000, coalesce(p_offset, 0))) AS off
  ),
  ts AS (
    SELECT q, q_like, lim, off, websearch_to_tsquery('simple', q) AS tsq
    FROM params
    WHERE q <> ''
  ),
  matched AS (
    SELECT
      p.id,
      p.is_in_stock,
      p.created_at,
      (
        CASE WHEN lower(p.sku) = lower(ts.q) OR (p.barcode IS NOT NULL AND p.barcode = ts.q) THEN 100.0 ELSE 0.0 END +
        CASE WHEN p.sku ILIKE (ts.q_like || '%') ESCAPE '\' THEN 25.0 ELSE 0.0 END +
        CASE WHEN p.search_vector IS NOT NULL AND ts.tsq <> ''::tsquery AND p.search_vector @@ ts.tsq
             THEN ts_rank_cd(p.search_vector, ts.tsq) * 15.0 ELSE 0.0 END +
        CASE WHEN p.name ILIKE ('%' || ts.q_like || '%') ESCAPE '\' THEN 10.0 ELSE 0.0 END +
        CASE WHEN b.name IS NOT NULL AND b.name ILIKE ('%' || ts.q_like || '%') ESCAPE '\' THEN 8.0 ELSE 0.0 END +
        greatest(
          similarity(lower(p.name), lower(ts.q)),
          CASE WHEN b.name IS NOT NULL THEN similarity(lower(b.name), lower(ts.q)) ELSE 0.0 END
        ) * 12.0
      ) AS rank_score
    FROM public.products p
    CROSS JOIN ts
    LEFT JOIN public.categories c ON c.id = p.category_id
    LEFT JOIN public.brands b ON b.id = p.brand_id
    WHERE p.is_active = true
      AND (p_category_slug IS NULL OR c.slug = p_category_slug)
      AND (p_brand_slug IS NULL OR b.slug = p_brand_slug)
      AND (p_pet_type IS NULL OR c.pet_type = p_pet_type)
      AND (NOT coalesce(p_on_sale, false) OR coalesce(p.is_on_sale, false) = true)
      AND (
        lower(p.sku) = lower(ts.q)
        OR p.sku ILIKE ('%' || ts.q_like || '%') ESCAPE '\'
        OR (p.barcode IS NOT NULL AND p.barcode = ts.q)
        OR (p.search_vector IS NOT NULL AND ts.tsq <> ''::tsquery AND p.search_vector @@ ts.tsq)
        OR p.name ILIKE ('%' || ts.q_like || '%') ESCAPE '\'
        OR coalesce(p.description, '') ILIKE ('%' || ts.q_like || '%') ESCAPE '\'
        OR (b.name IS NOT NULL AND b.name ILIKE ('%' || ts.q_like || '%') ESCAPE '\')
        OR similarity(lower(p.name), lower(ts.q)) >= 0.25
        OR (b.name IS NOT NULL AND similarity(lower(b.name), lower(ts.q)) >= 0.35)
      )
  )
  SELECT m.id, count(*) OVER () AS total_count
  FROM matched m
  ORDER BY coalesce(m.is_in_stock, false) DESC, m.rank_score DESC, m.created_at DESC
  LIMIT (SELECT lim FROM params)
  OFFSET (SELECT off FROM params);
$$;

REVOKE ALL ON FUNCTION public.search_products(TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_products(TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER) TO anon, authenticated;
