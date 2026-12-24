-- Clerk cutover: actor-aware RPC overloads for service-role server calls.
-- Server routes verify staff/ownership (Clerk session -> profile) and pass p_actor_id;
-- p_actor_id is trusted only because these overloads are granted to service_role only.

CREATE OR REPLACE FUNCTION public.apply_import_batch(p_batch_id UUID, p_actor_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID := coalesce(p_actor_id, (SELECT auth.uid()));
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
  IF NOT (SELECT private.is_staff()) AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_actor_id AND role IN ('admin', 'manager')) THEN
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
CREATE OR REPLACE FUNCTION public.rollback_import_batch(p_batch_id UUID, p_actor_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID := coalesce(p_actor_id, (SELECT auth.uid()));
  v_batch public.import_batches%ROWTYPE;
  v_item JSONB;
  v_pid BIGINT;
  v_snap_promo_id BIGINT;
  v_promo_still_active BOOLEAN;
  v_restored_ids BIGINT[] := '{}';
  v_restored INTEGER := 0;
  v_removed INTEGER := 0;
  v_archived_promos INTEGER := 0;
BEGIN
  IF NOT (SELECT private.is_staff()) AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_actor_id AND role IN ('admin', 'manager')) THEN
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

  WITH archived AS (
    UPDATE public.promotions
    SET status = 'archived'
    WHERE source_batch_id = p_batch_id
    RETURNING id
  )
  SELECT count(*) INTO v_archived_promos FROM archived;

  FOR v_item IN
    SELECT elem FROM jsonb_array_elements(coalesce(v_batch.applied_snapshot, '[]'::jsonb)) AS elem
  LOOP
    v_pid := (v_item ->> 'product_id')::bigint;
    IF coalesce((v_item ->> 'existed')::boolean, true) THEN
      v_snap_promo_id := NULLIF(v_item ->> 'active_promotion_id', '')::bigint;
      v_promo_still_active := false;

      IF v_snap_promo_id IS NOT NULL THEN
        SELECT EXISTS (
          SELECT 1 FROM public.promotions
          WHERE id = v_snap_promo_id
            AND status = 'active'
            AND (ends_at IS NULL OR ends_at > now())
        ) INTO v_promo_still_active;
      END IF;

      UPDATE public.products
      SET price = (v_item ->> 'price')::numeric,
          compare_at_price = NULLIF(v_item ->> 'compare_at_price', '')::numeric,
          base_price = NULLIF(v_item ->> 'base_price', '')::numeric,
          barcode = NULLIF(v_item ->> 'barcode', ''),
          unit = NULLIF(v_item ->> 'unit', ''),
          supplier_name = NULLIF(v_item ->> 'supplier_name', ''),
          external_group = NULLIF(v_item ->> 'external_group', ''),
          active_promotion_id = CASE WHEN v_promo_still_active THEN v_snap_promo_id ELSE NULL END,
          is_active = coalesce((v_item ->> 'is_active')::boolean, is_active)
      WHERE id = v_pid;

      v_restored_ids := array_append(v_restored_ids, v_pid);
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

  IF coalesce(array_length(v_restored_ids, 1), 0) > 0 THEN
    PERFORM public.recompute_product_prices(v_restored_ids, 'integer', 'highest_discount');
  END IF;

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

CREATE OR REPLACE FUNCTION public.cancel_order(p_order_id UUID, p_actor_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user_id UUID; v_status public.order_status; v_promo_code_id BIGINT;
BEGIN
  IF p_actor_id IS NULL THEN RAISE EXCEPTION 'not_allowed'; END IF;
  SELECT user_id, status, promo_code_id INTO v_user_id, v_status, v_promo_code_id
    FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order_not_found'; END IF;
  IF v_user_id IS DISTINCT FROM p_actor_id THEN RAISE EXCEPTION 'not_allowed'; END IF;
  IF v_status <> 'pending' THEN RAISE EXCEPTION 'cannot_cancel'; END IF;
  PERFORM set_config('app.change_source', 'web', true);
  PERFORM set_config('app.change_actor_id', p_actor_id::text, true);
  PERFORM set_config('app.change_note', 'Скасовано клієнтом на сайті', true);
  UPDATE public.orders SET status = 'cancelled' WHERE id = p_order_id;
  UPDATE public.products p SET stock_qty = p.stock_qty + agg.qty_sum
    FROM (SELECT product_id, SUM(qty)::integer AS qty_sum FROM public.order_items
          WHERE order_id = p_order_id AND product_id IS NOT NULL GROUP BY product_id) agg
    WHERE p.id = agg.product_id;
  IF v_promo_code_id IS NOT NULL THEN
    UPDATE public.promo_codes SET used_count = GREATEST(0, used_count - 1) WHERE id = v_promo_code_id;
    DELETE FROM public.promo_code_usages WHERE order_id = p_order_id;
  END IF;
END; $$;
REVOKE ALL ON FUNCTION public.cancel_order(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order(UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.update_order_details(
  p_order_id UUID, p_shipping_address JSONB, p_notes TEXT, p_actor_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user_id UUID; v_status public.order_status;
BEGIN
  IF p_actor_id IS NULL THEN RAISE EXCEPTION 'not_allowed'; END IF;
  SELECT user_id, status INTO v_user_id, v_status FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order_not_found'; END IF;
  IF v_user_id IS DISTINCT FROM p_actor_id THEN RAISE EXCEPTION 'not_allowed'; END IF;
  IF v_status <> 'pending' THEN RAISE EXCEPTION 'cannot_edit'; END IF;
  UPDATE public.orders
  SET shipping_address = p_shipping_address,
      notes = NULLIF(btrim(coalesce(p_notes, '')), ''),
      customer_name = COALESCE(NULLIF(btrim(coalesce(p_shipping_address ->> 'full_name', '')), ''), customer_name),
      customer_email = COALESCE(NULLIF(btrim(coalesce(p_shipping_address ->> 'email', '')), ''), customer_email),
      customer_phone = COALESCE(NULLIF(btrim(coalesce(p_shipping_address ->> 'phone', '')), ''), customer_phone)
  WHERE id = p_order_id;
END; $$;
REVOKE ALL ON FUNCTION public.update_order_details(UUID, JSONB, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_order_details(UUID, JSONB, TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.apply_import_batch(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_import_batch(UUID, UUID) TO service_role;
REVOKE ALL ON FUNCTION public.rollback_import_batch(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rollback_import_batch(UUID, UUID) TO service_role;
