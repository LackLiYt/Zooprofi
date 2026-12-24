-- Site Audit Part 2: Atomic Stock/Promo RPCs, Order Cancel Restock, Catalog Generated Columns, Outbox Claimed At

CREATE OR REPLACE FUNCTION public.restore_product_stock_atomic(
  p_product_id BIGINT,
  p_qty INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_next_qty INTEGER;
BEGIN
  IF NOT (
    current_user IN ('postgres', 'supabase_admin')
    OR coalesce(auth.role(), '') = 'service_role'
  ) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Invalid quantity' USING ERRCODE = '22023';
  END IF;

  UPDATE public.products
  SET stock_qty = stock_qty + p_qty
  WHERE id = p_product_id
  RETURNING stock_qty INTO v_next_qty;

  RETURN v_next_qty;
END;
$$;

REVOKE ALL ON FUNCTION public.restore_product_stock_atomic(BIGINT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_product_stock_atomic(BIGINT, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.release_promo_code_use(
  p_promo_code_id BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT (
    current_user IN ('postgres', 'supabase_admin')
    OR coalesce(auth.role(), '') = 'service_role'
  ) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.promo_codes
  SET used_count = GREATEST(0, used_count - 1)
  WHERE id = p_promo_code_id;
END;
$$;

REVOKE ALL ON FUNCTION public.release_promo_code_use(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_promo_code_use(BIGINT) TO service_role;

CREATE OR REPLACE FUNCTION public.adjust_product_stock_atomic(
  p_product_id BIGINT,
  p_delta INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_next_qty INTEGER;
BEGIN
  IF NOT (
    current_user IN ('postgres', 'supabase_admin')
    OR coalesce(auth.role(), '') = 'service_role'
    OR (SELECT private.is_staff())
  ) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_delta IS NULL THEN
    RAISE EXCEPTION 'Invalid delta' USING ERRCODE = '22023';
  END IF;

  UPDATE public.products
  SET stock_qty = GREATEST(0, stock_qty + p_delta)
  WHERE id = p_product_id
  RETURNING stock_qty INTO v_next_qty;

  RETURN v_next_qty;
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_product_stock_atomic(BIGINT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_product_stock_atomic(BIGINT, INTEGER) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_personal_promo_single_use()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_personal BOOLEAN := false;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT (is_personalized OR target_user_id IS NOT NULL OR target_tag IS NOT NULL)
    INTO v_is_personal
  FROM public.promo_codes
  WHERE id = NEW.promo_code_id
  FOR UPDATE;

  IF v_is_personal AND EXISTS (
    SELECT 1
    FROM public.promo_code_usages
    WHERE promo_code_id = NEW.promo_code_id
      AND user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'Promo code already used by this user' USING ERRCODE = '23505';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_personal_promo_single_use() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_promo_usages_enforce_personal_once ON public.promo_code_usages;
CREATE TRIGGER trg_promo_usages_enforce_personal_once
  BEFORE INSERT ON public.promo_code_usages
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_personal_promo_single_use();

CREATE OR REPLACE FUNCTION public.cancel_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid           UUID := (SELECT auth.uid());
  v_user_id       UUID;
  v_status        public.order_status;
  v_promo_code_id BIGINT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;

  SELECT user_id, status, promo_code_id
    INTO v_user_id, v_status, v_promo_code_id
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found';
  END IF;
  IF v_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'cannot_cancel';
  END IF;

  PERFORM set_config('app.change_source', 'web', true);
  PERFORM set_config('app.change_actor_id', v_uid::text, true);
  PERFORM set_config('app.change_note', 'Скасовано клієнтом на сайті', true);

  UPDATE public.orders
  SET status = 'cancelled'
  WHERE id = p_order_id;

  UPDATE public.products p
  SET stock_qty = p.stock_qty + agg.qty_sum
  FROM (
    SELECT product_id, SUM(qty)::integer AS qty_sum
    FROM public.order_items
    WHERE order_id = p_order_id AND product_id IS NOT NULL
    GROUP BY product_id
  ) agg
  WHERE p.id = agg.product_id;

  IF v_promo_code_id IS NOT NULL THEN
    UPDATE public.promo_codes
    SET used_count = GREATEST(0, used_count - 1)
    WHERE id = v_promo_code_id;

    DELETE FROM public.promo_code_usages
    WHERE order_id = p_order_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_order(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_order(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.update_order_details(
  p_order_id UUID,
  p_shipping_address JSONB,
  p_notes TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid     UUID := (SELECT auth.uid());
  v_user_id UUID;
  v_status  public.order_status;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;

  SELECT user_id, status INTO v_user_id, v_status
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found';
  END IF;
  IF v_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'cannot_edit';
  END IF;

  UPDATE public.orders
  SET shipping_address = p_shipping_address,
      notes = NULLIF(btrim(coalesce(p_notes, '')), ''),
      customer_name = COALESCE(NULLIF(btrim(coalesce(p_shipping_address ->> 'full_name', '')), ''), customer_name),
      customer_email = COALESCE(NULLIF(btrim(coalesce(p_shipping_address ->> 'email', '')), ''), customer_email),
      customer_phone = COALESCE(NULLIF(btrim(coalesce(p_shipping_address ->> 'phone', '')), ''), customer_phone)
  WHERE id = p_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_order_details(UUID, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_order_details(UUID, JSONB, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_order_status_with_audit(
  p_order_id UUID,
  p_new_status public.order_status,
  p_source TEXT DEFAULT 'admin'::text,
  p_actor_id UUID DEFAULT NULL::uuid,
  p_note TEXT DEFAULT NULL::text,
  p_expected_status public.order_status DEFAULT NULL::public.order_status,
  p_log_admin_audit BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_service     BOOLEAN := current_user IN ('postgres', 'supabase_admin')
                              OR coalesce(auth.role(), '') = 'service_role';
  v_actor          UUID;
  v_source         TEXT;
  v_old_status     public.order_status;
  v_promo_code_id  BIGINT;
  v_actor_is_staff BOOLEAN := false;
BEGIN
  IF NOT v_is_service AND NOT (SELECT private.is_staff()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT status, promo_code_id INTO v_old_status, v_promo_code_id
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF p_expected_status IS NOT NULL AND v_old_status IS DISTINCT FROM p_expected_status THEN
    RAISE EXCEPTION 'invalid_status_transition' USING ERRCODE = 'P0001';
  END IF;

  IF v_old_status = p_new_status THEN
    RETURN jsonb_build_object(
      'order_id', p_order_id,
      'old_status', v_old_status::text,
      'new_status', p_new_status::text,
      'changed', false
    );
  END IF;

  IF v_old_status IN ('cancelled', 'refunded') THEN
    RAISE EXCEPTION 'invalid_status_transition' USING ERRCODE = 'P0001';
  END IF;

  IF v_is_service THEN
    v_actor := p_actor_id;
    v_source := CASE
      WHEN p_source IN ('web', 'admin', 'telegram_bot', 'system') THEN p_source
      ELSE 'system'
    END;
  ELSE
    v_actor := (SELECT auth.uid());
    v_source := 'admin';
  END IF;

  PERFORM set_config('app.change_source', v_source, true);
  PERFORM set_config('app.change_actor_id', coalesce(v_actor::text, ''), true);
  PERFORM set_config('app.change_note', coalesce(p_note, ''), true);

  UPDATE public.orders
  SET status = p_new_status
  WHERE id = p_order_id;

  IF p_new_status = 'cancelled' THEN
    UPDATE public.products p
    SET stock_qty = p.stock_qty + agg.qty_sum
    FROM (
      SELECT product_id, SUM(qty)::integer AS qty_sum
      FROM public.order_items
      WHERE order_id = p_order_id AND product_id IS NOT NULL
      GROUP BY product_id
    ) agg
    WHERE p.id = agg.product_id;

    IF v_promo_code_id IS NOT NULL THEN
      UPDATE public.promo_codes
      SET used_count = GREATEST(0, used_count - 1)
      WHERE id = v_promo_code_id;

      DELETE FROM public.promo_code_usages
      WHERE order_id = p_order_id;
    END IF;
  END IF;

  IF p_log_admin_audit AND v_actor IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = v_actor
        AND p.role IN ('admin', 'manager')
    ) INTO v_actor_is_staff;

    IF v_actor_is_staff THEN
      INSERT INTO public.admin_audit_log (actor_id, action, target_table, target_id, details)
      VALUES (
        v_actor,
        'update_status',
        'orders',
        p_order_id::text,
        jsonb_build_object(
          'old_status', v_old_status::text,
          'new_status', p_new_status::text,
          'source', v_source,
          'note', p_note
        )
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'old_status', v_old_status::text,
    'new_status', p_new_status::text,
    'changed', true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_order_status_with_audit(UUID, public.order_status, TEXT, UUID, TEXT, public.order_status, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_order_status_with_audit(UUID, public.order_status, TEXT, UUID, TEXT, public.order_status, BOOLEAN) TO authenticated, service_role;

UPDATE public.products
SET compare_at_price = NULL
WHERE compare_at_price IS NOT NULL
  AND compare_at_price <= price;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_in_stock BOOLEAN
    GENERATED ALWAYS AS (stock_qty > 0) STORED;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_on_sale BOOLEAN
    GENERATED ALWAYS AS (compare_at_price IS NOT NULL AND compare_at_price > price) STORED;

CREATE INDEX IF NOT EXISTS idx_products_active_stock_created
  ON public.products (is_in_stock DESC, created_at DESC)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_products_active_sale_stock
  ON public.products (is_in_stock DESC, created_at DESC)
  WHERE is_active = true AND is_on_sale = true;

CREATE OR REPLACE FUNCTION public.recompute_product_prices(
  p_product_ids BIGINT[] DEFAULT NULL::bigint[],
  p_rounding TEXT DEFAULT 'integer'::text,
  p_conflict_mode TEXT DEFAULT 'highest_discount'::text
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
  IF NOT (
    current_user IN ('postgres', 'supabase_admin')
    OR coalesce(auth.role(), '') = 'service_role'
    OR (SELECT private.is_staff())
  ) THEN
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

REVOKE ALL ON FUNCTION public.recompute_product_prices(BIGINT[], TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recompute_product_prices(BIGINT[], TEXT, TEXT) TO authenticated, service_role;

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
  v_snap_promo_id BIGINT;
  v_promo_still_active BOOLEAN;
  v_restored_ids BIGINT[] := '{}';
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

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.products_search_vector_update() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.notification_log
  ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_notification_log_sending_claimed
  ON public.notification_log (claimed_at)
  WHERE status = 'sending';
