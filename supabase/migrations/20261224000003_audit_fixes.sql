-- Zooprofi: Comprehensive Audit Fixes (Security + Correctness + Covering Indexes)
-- Fixes:
--   1. protect_profile_phone_verification(): use auth.role() + current_user instead of raw request.jwt.claim.role
--   2. text_matches_all_tokens() & rule_matches_product(): explicit SET search_path = ''
--   3. deactivate_expired_promotions(): do NOT pass NULL to recompute_product_prices() when 0 rows match
--   4. apply_import_batch(): strip brand/alias tokens from include_terms for brand/query_pattern rules
--      so Cyrillic brand rules (e.g. "ВІСКАС", "ФАРМІНА") match English product names cleanly
--   5. Add covering indexes for new foreign keys

----------------------------
-- 1. Harden phone verification trigger
----------------------------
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

  IF NEW.phone IS DISTINCT FROM OLD.phone THEN
    NEW.phone_verified_at := NULL;
    NEW.phone_verified_via := NULL;
  END IF;

  RETURN NEW;
END;
$$;

----------------------------
-- 2. Lock search_path on matching helpers
----------------------------
CREATE OR REPLACE FUNCTION public.text_matches_all_tokens(p_haystack TEXT, p_phrase TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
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
SET search_path = ''
AS $$
DECLARE
  v_haystack TEXT;
  v_term TEXT;
BEGIN
  IF p_product.id = ANY(coalesce(p_rule.excluded_product_ids, '{}')) THEN
    RETURN FALSE;
  END IF;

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

  IF coalesce(array_length(p_rule.include_terms, 1), 0) > 0 THEN
    FOREACH v_term IN ARRAY p_rule.include_terms LOOP
      IF NOT public.text_matches_all_tokens(v_haystack, v_term) THEN
        RETURN FALSE;
      END IF;
    END LOOP;
  END IF;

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
-- 3. Fix recompute_product_prices() auth check using auth.role()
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
  IF coalesce(auth.role(), '') <> 'service_role'
     AND (SELECT auth.uid()) IS NOT NULL
     AND NOT (SELECT private.is_staff()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_product_ids IS NOT NULL AND coalesce(array_length(p_product_ids, 1), 0) = 0 THEN
    RETURN 0;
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
      v_base := COALESCE(v_prod.base_price, v_prod.price);
      UPDATE public.products
      SET price = v_base,
          compare_at_price = NULL,
          active_promotion_id = NULL
      WHERE id = v_prod.id;
      v_updated := v_updated + 1;
    END IF;
  END LOOP;

  RETURN v_updated;
END;
$$;

----------------------------
-- 4. Fix deactivate_expired_promotions(): never pass NULL array_agg
----------------------------
CREATE OR REPLACE FUNCTION public.deactivate_expired_promotions()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_expired_ids BIGINT[] := '{}';
  v_affected_ids BIGINT[] := '{}';
  v_recomputed INTEGER := 0;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role'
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

  SELECT coalesce(array_agg(id), '{}')
    INTO v_affected_ids
  FROM public.products
  WHERE active_promotion_id = ANY(v_expired_ids)
     OR (active_promotion_id IS NOT NULL AND stock_qty <= 0);

  IF coalesce(array_length(v_affected_ids, 1), 0) > 0 THEN
    v_recomputed := public.recompute_product_prices(
      v_affected_ids,
      'integer',
      'highest_discount'
    );
  END IF;

  RETURN jsonb_build_object(
    'expired_count', coalesce(array_length(v_expired_ids, 1), 0),
    'expired_ids', to_jsonb(v_expired_ids),
    'recomputed_products', v_recomputed
  );
END;
$$;

----------------------------
-- 5. Fix apply_import_batch(): strip brand/alias terms for brand & query_pattern rules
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
  v_filtered_terms TEXT[];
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

      -- Strip Cyrillic/English brand name & alias tokens when targeting a brand scope
      IF v_product_id IS NULL AND v_brand_id IS NOT NULL AND coalesce(array_length(v_include_terms, 1), 0) > 0 THEN
        SELECT coalesce(array_agg(t), '{}')
          INTO v_filtered_terms
        FROM unnest(v_include_terms) AS t
        WHERE lower(btrim(t)) NOT IN (
          SELECT lower(b.name) FROM public.brands b WHERE b.id = v_brand_id
          UNION ALL
          SELECT lower(b.slug) FROM public.brands b WHERE b.id = v_brand_id
          UNION ALL
          SELECT lower(a.raw_text) FROM public.product_aliases a
          WHERE a.entity_type = 'brand' AND a.brand_id = v_brand_id
        );
        v_include_terms := v_filtered_terms;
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

      IF v_target_type = 'brand' THEN
        v_include_terms := '{}';
      END IF;

      IF v_target_type = 'product' AND v_product_id IS NULL THEN
        v_skipped_count := v_skipped_count + 1;
        CONTINUE;
      END IF;

      IF v_target_type = 'brand' AND v_brand_id IS NULL THEN
        v_skipped_count := v_skipped_count + 1;
        CONTINUE;
      END IF;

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

----------------------------
-- 6. Covering indexes for new foreign keys
----------------------------
CREATE INDEX IF NOT EXISTS idx_import_batch_rows_matched_product
  ON public.import_batch_rows(matched_product_id) WHERE matched_product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_import_batch_rows_matched_brand
  ON public.import_batch_rows(matched_brand_id) WHERE matched_brand_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_import_batches_created_by
  ON public.import_batches(created_by) WHERE created_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_import_batches_published_by
  ON public.import_batches(published_by) WHERE published_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_product_aliases_created_by
  ON public.product_aliases(created_by) WHERE created_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_promotions_created_by
  ON public.promotions(created_by) WHERE created_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tg_auth_tokens_user_id
  ON public.telegram_auth_tokens(user_id) WHERE user_id IS NOT NULL;
