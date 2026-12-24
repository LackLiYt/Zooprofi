-- Zooprofi: Promotions Engine & Safe Excel/Text Import Staging
-- Purely additive migration: does NOT drop/rename existing columns or break storefront/checkout contracts.
-- Existing products.price & products.compare_at_price stay materialized and authoritative for storefront & POST /api/orders.

----------------------------
-- 0. Private helper schema (not exposed by PostgREST)
----------------------------
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.is_staff()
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
      AND role IN ('admin', 'manager')
  );
$$;

GRANT USAGE ON SCHEMA private TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.is_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_staff() TO authenticated, service_role;

----------------------------
-- 1. Additive columns on public.products
----------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS barcode TEXT,
  ADD COLUMN IF NOT EXISTS unit TEXT,
  ADD COLUMN IF NOT EXISTS base_price NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS supplier_name TEXT,
  ADD COLUMN IF NOT EXISTS external_group TEXT,
  ADD COLUMN IF NOT EXISTS active_promotion_id BIGINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_base_price_nonneg'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_base_price_nonneg
      CHECK (base_price IS NULL OR base_price >= 0);
  END IF;
END $$;

-- Backfill base_price safely (only where NULL)
UPDATE public.products
SET base_price = CASE
  WHEN compare_at_price IS NOT NULL AND compare_at_price > price THEN compare_at_price
  ELSE price
END
WHERE base_price IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode_unique
  ON public.products(barcode)
  WHERE barcode IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_active_promotion
  ON public.products(active_promotion_id)
  WHERE active_promotion_id IS NOT NULL;

----------------------------
-- 2. Promotions & Rules
----------------------------
CREATE TABLE IF NOT EXISTS public.promotions (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title            TEXT NOT NULL,
  description      TEXT,
  discount_percent NUMERIC(5, 2) NOT NULL CHECK (discount_percent > 0 AND discount_percent <= 95),
  status           TEXT NOT NULL DEFAULT 'active'
                   CHECK (status IN ('draft', 'active', 'paused', 'expired', 'archived')),
  end_condition    TEXT NOT NULL DEFAULT 'permanent'
                   CHECK (end_condition IN ('date', 'while_in_stock', 'permanent')),
  starts_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at          TIMESTAMPTZ,
  priority         INTEGER NOT NULL DEFAULT 0,
  source           TEXT NOT NULL DEFAULT 'manual'
                   CHECK (source IN ('manual', 'excel_import', 'text_paste')),
  source_batch_id  UUID,
  created_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_promotions_status ON public.promotions(status);
CREATE INDEX IF NOT EXISTS idx_promotions_ends_at ON public.promotions(ends_at) WHERE ends_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_promotions_batch ON public.promotions(source_batch_id) WHERE source_batch_id IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_active_promotion_fk'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_active_promotion_fk
      FOREIGN KEY (active_promotion_id) REFERENCES public.promotions(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.promotion_rules (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  promotion_id         BIGINT NOT NULL REFERENCES public.promotions(id) ON DELETE CASCADE,
  target_type          TEXT NOT NULL
                       CHECK (target_type IN ('brand', 'category', 'product', 'query_pattern')),
  brand_id             BIGINT REFERENCES public.brands(id) ON DELETE CASCADE,
  category_id          BIGINT REFERENCES public.categories(id) ON DELETE CASCADE,
  product_id           BIGINT REFERENCES public.products(id) ON DELETE CASCADE,
  include_terms        TEXT[] NOT NULL DEFAULT '{}',
  exclude_terms        TEXT[] NOT NULL DEFAULT '{}',
  excluded_product_ids BIGINT[] NOT NULL DEFAULT '{}',
  raw_source_text      TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_promotion_rules_promotion ON public.promotion_rules(promotion_id);
CREATE INDEX IF NOT EXISTS idx_promotion_rules_brand ON public.promotion_rules(brand_id) WHERE brand_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_promotion_rules_category ON public.promotion_rules(category_id) WHERE category_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_promotion_rules_product ON public.promotion_rules(product_id) WHERE product_id IS NOT NULL;

----------------------------
-- 3. Self-learning aliases (UK <-> EN brands & manual product mappings)
----------------------------
CREATE TABLE IF NOT EXISTS public.product_aliases (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('brand', 'product')),
  raw_text    TEXT NOT NULL,
  brand_id    BIGINT REFERENCES public.brands(id) ON DELETE CASCADE,
  product_id  BIGINT REFERENCES public.products(id) ON DELETE CASCADE,
  created_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (entity_type, raw_text),
  CONSTRAINT product_aliases_target_chk CHECK (
    (entity_type = 'brand' AND brand_id IS NOT NULL AND product_id IS NULL) OR
    (entity_type = 'product' AND product_id IS NOT NULL AND brand_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_product_aliases_brand ON public.product_aliases(brand_id) WHERE brand_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_product_aliases_product ON public.product_aliases(product_id) WHERE product_id IS NOT NULL;

-- Seed Ukrainian <-> English brand aliases for brands already present in DB
INSERT INTO public.product_aliases (entity_type, raw_text, brand_id)
SELECT 'brand', v.alias, b.id
FROM (VALUES
  ('роял канін', 'royal-canin'),
  ('роял', 'royal-canin'),
  ('віскас', 'whiskas'),
  ('вискас', 'whiskas'),
  ('пуріна', 'purina-pro-plan'),
  ('пурина', 'purina-pro-plan'),
  ('хілс', 'hills'),
  ('хіллс', 'hills'),
  ('акана', 'acana'),
  ('оріджен', 'orijen'),
  ('педігрі', 'pedigree'),
  ('кітікет', 'kitekat'),
  ('тріксі', 'trixie'),
  ('ферпласт', 'ferplast'),
  ('савік', 'savic'),
  ('фарміна', 'farmina'),
  ('фармина', 'farmina'),
  ('монж', 'monge'),
  ('петімпекс', 'petimpex'),
  ('петимпекс', 'petimpex'),
  ('гемон', 'gemon'),
  ('сімба', 'simba'),
  ('симба', 'simba')
) AS v(alias, slug)
JOIN public.brands b ON b.slug = v.slug
ON CONFLICT (entity_type, raw_text) DO NOTHING;

----------------------------
-- 4. Import Staging & Rollback Snapshots
----------------------------
CREATE TABLE IF NOT EXISTS public.import_batches (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind             TEXT NOT NULL CHECK (kind IN ('price_list', 'promotions', 'text_paste')),
  filename         TEXT,
  file_hash        TEXT,
  source_date      DATE,
  status           TEXT NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft', 'published', 'rolled_back', 'discarded')),
  default_options  JSONB NOT NULL DEFAULT '{}'::jsonb,
  summary          JSONB NOT NULL DEFAULT '{}'::jsonb,
  applied_snapshot JSONB,
  created_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  published_by     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  published_at     TIMESTAMPTZ,
  rolled_back_at   TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_import_batches_status ON public.import_batches(status);
CREATE INDEX IF NOT EXISTS idx_import_batches_hash ON public.import_batches(file_hash) WHERE file_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_import_batches_created ON public.import_batches(created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'promotions_source_batch_fk'
  ) THEN
    ALTER TABLE public.promotions
      ADD CONSTRAINT promotions_source_batch_fk
      FOREIGN KEY (source_batch_id) REFERENCES public.import_batches(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.import_batch_rows (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id            UUID NOT NULL REFERENCES public.import_batches(id) ON DELETE CASCADE,
  row_index           INTEGER NOT NULL,
  row_kind            TEXT NOT NULL
                      CHECK (row_kind IN ('product_price', 'promo_rule', 'group_header', 'ignored')),
  raw_data            JSONB NOT NULL DEFAULT '{}'::jsonb,
  parsed_data         JSONB NOT NULL DEFAULT '{}'::jsonb,
  match_status        TEXT NOT NULL DEFAULT 'unmatched'
                      CHECK (match_status IN ('exact', 'alias', 'fuzzy', 'ambiguous', 'unmatched', 'conflict', 'ignored')),
  match_confidence    NUMERIC(4, 3) NOT NULL DEFAULT 0,
  matched_product_id  BIGINT REFERENCES public.products(id) ON DELETE SET NULL,
  matched_brand_id    BIGINT REFERENCES public.brands(id) ON DELETE SET NULL,
  matched_product_ids BIGINT[] NOT NULL DEFAULT '{}',
  warnings            JSONB NOT NULL DEFAULT '[]'::jsonb,
  resolution          JSONB NOT NULL DEFAULT '{}'::jsonb,
  approved            BOOLEAN NOT NULL DEFAULT FALSE,
  before_json         JSONB,
  after_json          JSONB,
  apply_error         TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_import_batch_rows_batch ON public.import_batch_rows(batch_id, row_index);
CREATE INDEX IF NOT EXISTS idx_import_batch_rows_status ON public.import_batch_rows(batch_id, match_status);

----------------------------
-- 5. Updated-at trigger on promotions
----------------------------
DROP TRIGGER IF EXISTS trg_promotions_updated_at ON public.promotions;
CREATE TRIGGER trg_promotions_updated_at
  BEFORE UPDATE ON public.promotions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

----------------------------
-- 6. Row-Level Security
----------------------------
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotion_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batch_rows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS promotions_select_public ON public.promotions;
CREATE POLICY promotions_select_public ON public.promotions
  FOR SELECT USING (
    status = 'active'
    OR (SELECT private.is_staff())
  );

DROP POLICY IF EXISTS promotions_write_staff ON public.promotions;
CREATE POLICY promotions_write_staff ON public.promotions
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

DROP POLICY IF EXISTS promotion_rules_select_public ON public.promotion_rules;
CREATE POLICY promotion_rules_select_public ON public.promotion_rules
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.promotions pr
      WHERE pr.id = promotion_id AND pr.status = 'active'
    )
    OR (SELECT private.is_staff())
  );

DROP POLICY IF EXISTS promotion_rules_write_staff ON public.promotion_rules;
CREATE POLICY promotion_rules_write_staff ON public.promotion_rules
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

DROP POLICY IF EXISTS product_aliases_staff ON public.product_aliases;
CREATE POLICY product_aliases_staff ON public.product_aliases
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

DROP POLICY IF EXISTS import_batches_staff ON public.import_batches;
CREATE POLICY import_batches_staff ON public.import_batches
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

DROP POLICY IF EXISTS import_batch_rows_staff ON public.import_batch_rows;
CREATE POLICY import_batch_rows_staff ON public.import_batch_rows
  FOR ALL TO authenticated
  USING ((SELECT private.is_staff()))
  WITH CHECK ((SELECT private.is_staff()));

----------------------------
-- 7. Pure matching & pricing helpers
----------------------------
CREATE OR REPLACE FUNCTION public.text_matches_all_tokens(p_haystack TEXT, p_phrase TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_norm_hay TEXT := lower(coalesce(p_haystack, ''));
  v_token TEXT;
BEGIN
  IF p_phrase IS NULL OR btrim(p_phrase) = '' THEN
    RETURN FALSE;
  END IF;

  FOR v_token IN
    SELECT tok
    FROM unnest(regexp_split_to_array(lower(btrim(p_phrase)), '[^[:alnum:]]+')) AS tok
    WHERE length(tok) >= 2
  LOOP
    IF position(v_token IN v_norm_hay) = 0 THEN
      IF length(v_token) >= 6 AND position(left(v_token, length(v_token) - 2) IN v_norm_hay) > 0 THEN
        CONTINUE;
      ELSIF length(v_token) = 5 AND position(left(v_token, 4) IN v_norm_hay) > 0 THEN
        CONTINUE;
      END IF;
      RETURN FALSE;
    END IF;
  END LOOP;

  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.rule_matches_product(
  p_rule public.promotion_rules,
  p_product public.products
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_haystack TEXT;
  v_term TEXT;
BEGIN
  -- Explicit manual exclusion always wins
  IF p_product.id = ANY(coalesce(p_rule.excluded_product_ids, '{}')) THEN
    RETURN FALSE;
  END IF;

  -- Check base scope
  IF p_rule.target_type = 'product' THEN
    IF p_rule.product_id IS DISTINCT FROM p_product.id THEN
      RETURN FALSE;
    END IF;
  ELSIF p_rule.target_type = 'brand' THEN
    IF p_rule.brand_id IS NULL OR p_product.brand_id IS DISTINCT FROM p_rule.brand_id THEN
      RETURN FALSE;
    END IF;
  ELSIF p_rule.target_type = 'category' THEN
    IF p_rule.category_id IS NULL OR p_product.category_id IS DISTINCT FROM p_rule.category_id THEN
      RETURN FALSE;
    END IF;
  ELSIF p_rule.target_type = 'query_pattern' THEN
    IF p_rule.brand_id IS NOT NULL AND p_product.brand_id IS DISTINCT FROM p_rule.brand_id THEN
      RETURN FALSE;
    END IF;
    IF p_rule.category_id IS NOT NULL AND p_product.category_id IS DISTINCT FROM p_rule.category_id THEN
      RETURN FALSE;
    END IF;
    IF coalesce(array_length(p_rule.include_terms, 1), 0) = 0 THEN
      RETURN FALSE;
    END IF;
  ELSE
    RETURN FALSE;
  END IF;

  v_haystack := concat_ws(' ', p_product.name, p_product.sku, p_product.barcode, p_product.external_group);

  -- All include_terms must match
  IF coalesce(array_length(p_rule.include_terms, 1), 0) > 0 THEN
    FOREACH v_term IN ARRAY p_rule.include_terms LOOP
      IF NOT public.text_matches_all_tokens(v_haystack, v_term) THEN
        RETURN FALSE;
      END IF;
    END LOOP;
  END IF;

  -- No exclude_term may match ("окрім ...")
  IF coalesce(array_length(p_rule.exclude_terms, 1), 0) > 0 THEN
    FOREACH v_term IN ARRAY p_rule.exclude_terms LOOP
      IF public.text_matches_all_tokens(v_haystack, v_term) THEN
        RETURN FALSE;
      END IF;
    END LOOP;
  END IF;

  RETURN TRUE;
END;
$$;

----------------------------
-- 8. Deterministic price recomputation (anti-double-discount)
----------------------------
CREATE OR REPLACE FUNCTION public.recompute_product_prices(
  p_product_ids BIGINT[] DEFAULT NULL,
  p_rounding TEXT DEFAULT 'integer',
  p_conflict_mode TEXT DEFAULT 'highest_discount'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_prod public.products%ROWTYPE;
  v_base NUMERIC(10, 2);
  v_new_price NUMERIC(10, 2);
  v_winner_id BIGINT;
  v_winner_pct NUMERIC(5, 2);
  v_updated INTEGER := 0;
BEGIN
  IF coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND auth.uid() IS NOT NULL
     AND NOT (SELECT private.is_staff()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  FOR v_prod IN
    SELECT *
    FROM public.products
    WHERE p_product_ids IS NULL OR id = ANY(p_product_ids)
    FOR UPDATE
  LOOP
    SELECT pr.id, pr.discount_percent
      INTO v_winner_id, v_winner_pct
    FROM public.promotion_rules r
    JOIN public.promotions pr ON pr.id = r.promotion_id
    WHERE pr.status = 'active'
      AND pr.starts_at <= now()
      AND (pr.ends_at IS NULL OR pr.ends_at > now())
      AND (pr.end_condition <> 'while_in_stock' OR v_prod.stock_qty > 0)
      AND public.rule_matches_product(r, v_prod)
    ORDER BY
      CASE WHEN p_conflict_mode = 'specific_priority' THEN
        CASE r.target_type
          WHEN 'product' THEN 4
          WHEN 'query_pattern' THEN 3
          WHEN 'category' THEN 2
          WHEN 'brand' THEN 1
          ELSE 0
        END
      ELSE 0 END DESC,
      CASE WHEN p_conflict_mode = 'specific_priority' THEN pr.priority ELSE 0 END DESC,
      pr.discount_percent DESC,
      pr.priority DESC,
      pr.id DESC
    LIMIT 1;

    IF v_winner_id IS NOT NULL THEN
      -- Always compute from base_price so double-discounting is impossible
      v_base := COALESCE(
        CASE WHEN v_prod.base_price IS NOT NULL AND v_prod.base_price > 0 THEN v_prod.base_price ELSE NULL END,
        CASE WHEN v_prod.compare_at_price IS NOT NULL AND v_prod.compare_at_price > v_prod.price THEN v_prod.compare_at_price ELSE NULL END,
        v_prod.price
      );

      IF p_rounding = 'exact' THEN
        v_new_price := GREATEST(0.01, ROUND(v_base * (1 - v_winner_pct / 100.0), 2));
      ELSIF p_rounding = 'half_uah' THEN
        v_new_price := GREATEST(0.01, ROUND(v_base * (1 - v_winner_pct / 100.0) * 2.0) / 2.0);
      ELSE
        v_new_price := GREATEST(0.01, ROUND(v_base * (1 - v_winner_pct / 100.0), 0));
      END IF;

      IF v_prod.price IS DISTINCT FROM v_new_price
         OR v_prod.compare_at_price IS DISTINCT FROM (CASE WHEN v_new_price < v_base THEN v_base ELSE NULL END)
         OR v_prod.base_price IS DISTINCT FROM v_base
         OR v_prod.active_promotion_id IS DISTINCT FROM v_winner_id THEN
        UPDATE public.products
        SET base_price = v_base,
            price = v_new_price,
            compare_at_price = CASE WHEN v_new_price < v_base THEN v_base ELSE NULL END,
            active_promotion_id = v_winner_id
        WHERE id = v_prod.id;
        v_updated := v_updated + 1;
      END IF;
    ELSIF v_prod.active_promotion_id IS NOT NULL THEN
      -- Product previously belonged to a managed campaign: cleanly restore base_price
      v_base := COALESCE(v_prod.base_price, v_prod.price);
      UPDATE public.products
      SET price = v_base,
          compare_at_price = NULL,
          active_promotion_id = NULL
      WHERE id = v_prod.id;
      v_updated := v_updated + 1;
    END IF;
    -- Legacy manual compare_at_price products (active_promotion_id IS NULL) are left untouched
  END LOOP;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_product_prices(BIGINT[], TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recompute_product_prices(BIGINT[], TEXT, TEXT) TO authenticated, service_role;

----------------------------
-- 9. Deactivate expired & out-of-stock promos
----------------------------
CREATE OR REPLACE FUNCTION public.deactivate_expired_promotions()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_expired_ids BIGINT[];
  v_recomputed INTEGER;
BEGIN
  IF coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND NOT (SELECT private.is_staff()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  WITH expired AS (
    UPDATE public.promotions
    SET status = 'expired'
    WHERE status = 'active'
      AND end_condition = 'date'
      AND ends_at IS NOT NULL
      AND ends_at <= now()
    RETURNING id
  )
  SELECT coalesce(array_agg(id), '{}') INTO v_expired_ids FROM expired;

  -- Recompute products affected by expired promos or while_in_stock promos at stock_qty = 0
  v_recomputed := public.recompute_product_prices(
    (
      SELECT array_agg(id)
      FROM public.products
      WHERE active_promotion_id = ANY(v_expired_ids)
         OR (active_promotion_id IS NOT NULL AND stock_qty <= 0)
    ),
    'integer',
    'highest_discount'
  );

  RETURN jsonb_build_object(
    'expired_count', coalesce(array_length(v_expired_ids, 1), 0),
    'expired_ids', to_jsonb(v_expired_ids),
    'recomputed_products', v_recomputed
  );
END;
$$;

REVOKE ALL ON FUNCTION public.deactivate_expired_promotions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deactivate_expired_promotions() TO authenticated, service_role;

----------------------------
-- 10. Atomic publish & 1-click rollback RPCs
----------------------------
CREATE OR REPLACE FUNCTION public.apply_import_batch(p_batch_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID := (SELECT auth.uid());
  v_batch public.import_batches%ROWTYPE;
  v_row public.import_batch_rows%ROWTYPE;
  v_rounding TEXT;
  v_conflict_mode TEXT;
  v_create_drafts BOOLEAN;
  v_touched_ids BIGINT[] := '{}';
  v_created_promo_ids BIGINT[] := '{}';
  v_snapshot JSONB := '[]'::jsonb;
  v_snap_ids BIGINT[] := '{}';
  v_updated_count INTEGER := 0;
  v_created_count INTEGER := 0;
  v_skipped_count INTEGER := 0;
  v_new_prod_id BIGINT;
  v_new_promo_id BIGINT;
  v_existing_prod public.products%ROWTYPE;
  v_base NUMERIC(10, 2);
  v_barcode TEXT;
  v_name TEXT;
  v_unit TEXT;
  v_supplier TEXT;
  v_group TEXT;
  v_slug TEXT;
  v_sku TEXT;
  v_pct NUMERIC(5, 2);
  v_end_cond TEXT;
  v_ends_at TIMESTAMPTZ;
  v_block_title TEXT;
  v_target_type TEXT;
  v_brand_id BIGINT;
  v_product_id BIGINT;
  v_include_terms TEXT[];
  v_exclude_terms TEXT[];
  v_excluded_ids BIGINT[];
  v_promo_key TEXT;
  v_promo_map JSONB := '{}'::jsonb;
  v_rule_prod_ids BIGINT[];
  v_pid BIGINT;
BEGIN
  IF NOT (SELECT private.is_staff()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_batch
  FROM public.import_batches
  WHERE id = p_batch_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Batch not found';
  END IF;

  IF v_batch.status <> 'draft' THEN
    RAISE EXCEPTION 'Batch already processed (status: %)', v_batch.status;
  END IF;

  v_rounding := coalesce(v_batch.default_options ->> 'roundingMode', 'integer');
  v_conflict_mode := coalesce(v_batch.default_options ->> 'conflictMode', 'highest_discount');
  v_create_drafts := coalesce((v_batch.default_options ->> 'createNewAsDrafts')::boolean, false);

  IF v_batch.kind = 'price_list' THEN
    FOR v_row IN
      SELECT * FROM public.import_batch_rows
      WHERE batch_id = p_batch_id AND row_kind = 'product_price'
      ORDER BY row_index
    LOOP
      IF NOT v_row.approved THEN
        v_skipped_count := v_skipped_count + 1;
        CONTINUE;
      END IF;

      v_base := COALESCE(
        NULLIF(v_row.resolution ->> 'price', '')::numeric,
        NULLIF(v_row.parsed_data ->> 'price', '')::numeric
      );
      IF v_base IS NULL OR v_base <= 0 THEN
        v_skipped_count := v_skipped_count + 1;
        CONTINUE;
      END IF;

      v_barcode := NULLIF(btrim(coalesce(v_row.resolution ->> 'barcode', v_row.parsed_data ->> 'barcode')), '');
      v_name := coalesce(NULLIF(btrim(v_row.resolution ->> 'name'), ''), v_row.parsed_data ->> 'name');
      v_unit := NULLIF(btrim(coalesce(v_row.resolution ->> 'unit', v_row.parsed_data ->> 'unit')), '');
      v_supplier := NULLIF(btrim(v_row.parsed_data ->> 'supplier'), '');
      v_group := NULLIF(btrim(v_row.parsed_data ->> 'group'), '');

      IF v_row.matched_product_id IS NOT NULL THEN
        SELECT * INTO v_existing_prod
        FROM public.products
        WHERE id = v_row.matched_product_id
        FOR UPDATE;

        IF FOUND THEN
          IF NOT (v_existing_prod.id = ANY(v_snap_ids)) THEN
            v_snapshot := v_snapshot || jsonb_build_array(jsonb_build_object(
              'existed', true,
              'product_id', v_existing_prod.id,
              'price', v_existing_prod.price,
              'compare_at_price', v_existing_prod.compare_at_price,
              'base_price', v_existing_prod.base_price,
              'barcode', v_existing_prod.barcode,
              'unit', v_existing_prod.unit,
              'supplier_name', v_existing_prod.supplier_name,
              'external_group', v_existing_prod.external_group,
              'active_promotion_id', v_existing_prod.active_promotion_id,
              'is_active', v_existing_prod.is_active
            ));
            v_snap_ids := array_append(v_snap_ids, v_existing_prod.id);
          END IF;

          UPDATE public.products
          SET base_price = v_base,
              price = CASE WHEN active_promotion_id IS NULL AND (compare_at_price IS NULL OR compare_at_price <= price) THEN v_base ELSE price END,
              barcode = COALESCE(v_existing_prod.barcode, v_barcode),
              unit = COALESCE(v_unit, v_existing_prod.unit),
              supplier_name = COALESCE(v_supplier, v_existing_prod.supplier_name),
              external_group = COALESCE(v_group, v_existing_prod.external_group),
              source = 'excel_sync'
          WHERE id = v_existing_prod.id;

          v_touched_ids := array_append(v_touched_ids, v_existing_prod.id);
          v_updated_count := v_updated_count + 1;

          INSERT INTO public.sync_log (product_sku, direction, changed_fields, conflict, metadata)
          VALUES (
            v_existing_prod.sku,
            'excel_to_db',
            ARRAY['base_price', 'barcode', 'unit'],
            false,
            jsonb_build_object('batch_id', p_batch_id, 'old_base_price', v_existing_prod.base_price, 'new_base_price', v_base)
          );
        END IF;
      ELSIF v_create_drafts AND v_name IS NOT NULL THEN
        v_sku := COALESCE(v_barcode, 'IMP-' || substr(md5(p_batch_id::text || '-' || v_row.row_index::text), 1, 8));
        v_slug := 'imp-' || lower(regexp_replace(v_sku, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || v_row.row_index::text;

        INSERT INTO public.products (
          sku, barcode, name, slug, brand_id, price, base_price, stock_qty,
          unit, supplier_name, external_group, is_active, source
        )
        VALUES (
          v_sku, v_barcode, v_name, v_slug, v_row.matched_brand_id, v_base, v_base, 0,
          v_unit, v_supplier, v_group, false, 'excel_sync'
        )
        ON CONFLICT DO NOTHING
        RETURNING id INTO v_new_prod_id;

        IF v_new_prod_id IS NOT NULL THEN
          v_snapshot := v_snapshot || jsonb_build_array(jsonb_build_object(
            'existed', false,
            'product_id', v_new_prod_id
          ));
          v_touched_ids := array_append(v_touched_ids, v_new_prod_id);
          v_created_count := v_created_count + 1;

          INSERT INTO public.sync_log (product_sku, direction, changed_fields, conflict, metadata)
          VALUES (
            v_sku,
            'excel_to_db',
            ARRAY['create_draft'],
            false,
            jsonb_build_object('batch_id', p_batch_id, 'name', v_name, 'base_price', v_base)
          );
        ELSE
          v_skipped_count := v_skipped_count + 1;
        END IF;
      ELSE
        v_skipped_count := v_skipped_count + 1;
      END IF;
    END LOOP;

    IF coalesce(array_length(v_touched_ids, 1), 0) > 0 THEN
      PERFORM public.recompute_product_prices(v_touched_ids, v_rounding, v_conflict_mode);
    END IF;

  ELSIF v_batch.kind IN ('promotions', 'text_paste') THEN
    FOR v_row IN
      SELECT * FROM public.import_batch_rows
      WHERE batch_id = p_batch_id AND row_kind = 'promo_rule'
      ORDER BY row_index
    LOOP
      IF NOT v_row.approved THEN
        v_skipped_count := v_skipped_count + 1;
        CONTINUE;
      END IF;

      v_pct := COALESCE(
        NULLIF(v_row.resolution ->> 'discount_percent', '')::numeric,
        NULLIF(v_row.parsed_data ->> 'discountPercent', '')::numeric
      );
      IF v_pct IS NULL OR v_pct <= 0 OR v_pct > 95 THEN
        v_skipped_count := v_skipped_count + 1;
        CONTINUE;
      END IF;

      v_end_cond := coalesce(
        NULLIF(v_row.resolution ->> 'end_condition', ''),
        NULLIF(v_row.parsed_data ->> 'endCondition', ''),
        'permanent'
      );
      v_ends_at := CASE
        WHEN v_end_cond = 'date' THEN COALESCE(
          NULLIF(v_row.resolution ->> 'ends_at', '')::timestamptz,
          NULLIF(v_row.parsed_data ->> 'endsAt', '')::timestamptz
        )
        ELSE NULL
      END;
      v_block_title := coalesce(
        NULLIF(v_row.resolution ->> 'block_title', ''),
        NULLIF(v_row.parsed_data ->> 'blockTitle', ''),
        'Акція -' || v_pct::text || '%'
      );

      v_promo_key := v_pct::text || '|' || v_end_cond || '|' || coalesce(v_ends_at::text, '') || '|' || v_block_title;

      IF v_promo_map ? v_promo_key THEN
        v_new_promo_id := (v_promo_map ->> v_promo_key)::bigint;
      ELSE
        INSERT INTO public.promotions (
          title, discount_percent, status, end_condition, ends_at,
          source, source_batch_id, created_by
        )
        VALUES (
          v_block_title,
          v_pct,
          'active',
          v_end_cond,
          v_ends_at,
          CASE WHEN v_batch.kind = 'text_paste' THEN 'text_paste' ELSE 'excel_import' END,
          p_batch_id,
          v_actor
        )
        RETURNING id INTO v_new_promo_id;

        v_promo_map := jsonb_set(v_promo_map, ARRAY[v_promo_key], to_jsonb(v_new_promo_id));
        v_created_promo_ids := array_append(v_created_promo_ids, v_new_promo_id);
        v_created_count := v_created_count + 1;
      END IF;

      v_product_id := v_row.matched_product_id;
      v_brand_id := v_row.matched_brand_id;

      IF jsonb_typeof(v_row.resolution -> 'include_terms') = 'array' THEN
        SELECT coalesce(array_agg(x), '{}') INTO v_include_terms
        FROM jsonb_array_elements_text(v_row.resolution -> 'include_terms') AS x;
      ELSIF jsonb_typeof(v_row.parsed_data -> 'includeTerms') = 'array' THEN
        SELECT coalesce(array_agg(x), '{}') INTO v_include_terms
        FROM jsonb_array_elements_text(v_row.parsed_data -> 'includeTerms') AS x;
      ELSE
        v_include_terms := '{}';
      END IF;

      IF jsonb_typeof(v_row.resolution -> 'exclude_terms') = 'array' THEN
        SELECT coalesce(array_agg(x), '{}') INTO v_exclude_terms
        FROM jsonb_array_elements_text(v_row.resolution -> 'exclude_terms') AS x;
      ELSIF jsonb_typeof(v_row.parsed_data -> 'excludeTerms') = 'array' THEN
        SELECT coalesce(array_agg(x), '{}') INTO v_exclude_terms
        FROM jsonb_array_elements_text(v_row.parsed_data -> 'excludeTerms') AS x;
      ELSE
        v_exclude_terms := '{}';
      END IF;

      IF jsonb_typeof(v_row.resolution -> 'excluded_product_ids') = 'array' THEN
        SELECT coalesce(array_agg(x::bigint), '{}') INTO v_excluded_ids
        FROM jsonb_array_elements_text(v_row.resolution -> 'excluded_product_ids') AS x;
      ELSE
        v_excluded_ids := '{}';
      END IF;

      v_target_type := coalesce(
        NULLIF(v_row.resolution ->> 'target_type', ''),
        CASE
          WHEN v_product_id IS NOT NULL THEN 'product'
          WHEN v_brand_id IS NOT NULL AND coalesce(array_length(v_include_terms, 1), 0) = 0 THEN 'brand'
          WHEN coalesce(array_length(v_include_terms, 1), 0) > 0 THEN 'query_pattern'
          ELSE 'product'
        END
      );

      IF v_target_type = 'product' AND v_product_id IS NULL THEN
        v_skipped_count := v_skipped_count + 1;
        CONTINUE;
      END IF;

      INSERT INTO public.promotion_rules (
        promotion_id, target_type, brand_id, product_id,
        include_terms, exclude_terms, excluded_product_ids, raw_source_text
      )
      VALUES (
        v_new_promo_id,
        v_target_type,
        CASE WHEN v_target_type IN ('brand', 'query_pattern') THEN v_brand_id ELSE NULL END,
        CASE WHEN v_target_type = 'product' THEN v_product_id ELSE NULL END,
        v_include_terms,
        v_exclude_terms,
        v_excluded_ids,
        v_row.raw_data ->> 'text'
      );

      -- Snapshot every product matched by this rule BEFORE recomputing prices
      SELECT coalesce(array_agg(p.id), '{}')
        INTO v_rule_prod_ids
      FROM public.products p
      JOIN public.promotion_rules r ON r.promotion_id = v_new_promo_id
      WHERE public.rule_matches_product(r, p);

      FOREACH v_pid IN ARRAY v_rule_prod_ids LOOP
        IF NOT (v_pid = ANY(v_snap_ids)) THEN
          SELECT * INTO v_existing_prod FROM public.products WHERE id = v_pid FOR UPDATE;
          IF FOUND THEN
            v_snapshot := v_snapshot || jsonb_build_array(jsonb_build_object(
              'existed', true,
              'product_id', v_existing_prod.id,
              'price', v_existing_prod.price,
              'compare_at_price', v_existing_prod.compare_at_price,
              'base_price', v_existing_prod.base_price,
              'barcode', v_existing_prod.barcode,
              'unit', v_existing_prod.unit,
              'supplier_name', v_existing_prod.supplier_name,
              'external_group', v_existing_prod.external_group,
              'active_promotion_id', v_existing_prod.active_promotion_id,
              'is_active', v_existing_prod.is_active
            ));
            v_snap_ids := array_append(v_snap_ids, v_pid);
            v_touched_ids := array_append(v_touched_ids, v_pid);
          END IF;
        END IF;
      END LOOP;
    END LOOP;

    IF coalesce(array_length(v_touched_ids, 1), 0) > 0 THEN
      v_updated_count := public.recompute_product_prices(v_touched_ids, v_rounding, v_conflict_mode);
    END IF;
  END IF;

  UPDATE public.import_batches
  SET status = 'published',
      published_by = v_actor,
      published_at = now(),
      applied_snapshot = v_snapshot,
      summary = v_batch.summary || jsonb_build_object(
        'published_updated', v_updated_count,
        'published_created', v_created_count,
        'published_skipped', v_skipped_count,
        'created_promotion_ids', to_jsonb(v_created_promo_ids)
      )
  WHERE id = p_batch_id;

  INSERT INTO public.admin_audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_actor,
    'publish_import_batch',
    'import_batches',
    p_batch_id::text,
    jsonb_build_object(
      'kind', v_batch.kind,
      'updated', v_updated_count,
      'created', v_created_count,
      'skipped', v_skipped_count,
      'created_promotion_ids', to_jsonb(v_created_promo_ids)
    )
  );

  RETURN jsonb_build_object(
    'batch_id', p_batch_id,
    'updated', v_updated_count,
    'created', v_created_count,
    'skipped', v_skipped_count,
    'created_promotion_ids', to_jsonb(v_created_promo_ids)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_import_batch(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_import_batch(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.rollback_import_batch(p_batch_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID := (SELECT auth.uid());
  v_batch public.import_batches%ROWTYPE;
  v_item JSONB;
  v_pid BIGINT;
  v_restored INTEGER := 0;
  v_removed INTEGER := 0;
  v_archived_promos INTEGER := 0;
BEGIN
  IF NOT (SELECT private.is_staff()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_batch
  FROM public.import_batches
  WHERE id = p_batch_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Batch not found';
  END IF;

  IF v_batch.status <> 'published' THEN
    RAISE EXCEPTION 'Only published batches can be rolled back (status: %)', v_batch.status;
  END IF;

  -- Archive promotions created by this batch first
  WITH archived AS (
    UPDATE public.promotions
    SET status = 'archived'
    WHERE source_batch_id = p_batch_id
    RETURNING id
  )
  SELECT count(*) INTO v_archived_promos FROM archived;

  -- Restore product snapshots in reverse order
  FOR v_item IN
    SELECT elem FROM jsonb_array_elements(coalesce(v_batch.applied_snapshot, '[]'::jsonb)) AS elem
  LOOP
    v_pid := (v_item ->> 'product_id')::bigint;
    IF coalesce((v_item ->> 'existed')::boolean, true) THEN
      UPDATE public.products
      SET price = (v_item ->> 'price')::numeric,
          compare_at_price = NULLIF(v_item ->> 'compare_at_price', '')::numeric,
          base_price = NULLIF(v_item ->> 'base_price', '')::numeric,
          barcode = NULLIF(v_item ->> 'barcode', ''),
          unit = NULLIF(v_item ->> 'unit', ''),
          supplier_name = NULLIF(v_item ->> 'supplier_name', ''),
          external_group = NULLIF(v_item ->> 'external_group', ''),
          active_promotion_id = NULLIF(v_item ->> 'active_promotion_id', '')::bigint,
          is_active = coalesce((v_item ->> 'is_active')::boolean, is_active)
      WHERE id = v_pid;
      v_restored := v_restored + 1;
    ELSE
      IF EXISTS (SELECT 1 FROM public.order_items WHERE product_id = v_pid) THEN
        UPDATE public.products SET is_active = false WHERE id = v_pid;
      ELSE
        DELETE FROM public.products WHERE id = v_pid;
      END IF;
      v_removed := v_removed + 1;
    END IF;
  END LOOP;

  UPDATE public.import_batches
  SET status = 'rolled_back',
      rolled_back_at = now()
  WHERE id = p_batch_id;

  INSERT INTO public.admin_audit_log (actor_id, action, target_table, target_id, details)
  VALUES (
    v_actor,
    'rollback_import_batch',
    'import_batches',
    p_batch_id::text,
    jsonb_build_object(
      'restored_products', v_restored,
      'removed_drafts', v_removed,
      'archived_promotions', v_archived_promos
    )
  );

  RETURN jsonb_build_object(
    'batch_id', p_batch_id,
    'restored_products', v_restored,
    'removed_drafts', v_removed,
    'archived_promotions', v_archived_promos
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rollback_import_batch(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rollback_import_batch(UUID) TO authenticated;
