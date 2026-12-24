-- Zooprofi: Audit Hardening Migration
-- 1. Adds atomic p_expected_status check and staff-only admin_audit_log guard to set_order_status_with_audit
-- 2. Adds atomic record_sms_otp_failure() RPC to eliminate concurrent OTP attempt races

----------------------------
-- 1. Replace 5-arg overload cleanly with 7-arg signature (backward-compatible defaults)
----------------------------
DROP FUNCTION IF EXISTS public.set_order_status_with_audit(
  UUID,
  public.order_status,
  TEXT,
  UUID,
  TEXT
);

CREATE OR REPLACE FUNCTION public.set_order_status_with_audit(
  p_order_id        UUID,
  p_new_status      public.order_status,
  p_source          TEXT DEFAULT 'admin',
  p_actor_id        UUID DEFAULT NULL,
  p_note            TEXT DEFAULT NULL,
  p_expected_status public.order_status DEFAULT NULL,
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
  v_actor_is_staff BOOLEAN := false;
BEGIN
  IF NOT v_is_service AND NOT private.is_staff() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT status INTO v_old_status
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Atomic guard against TOCTOU races (e.g., customer cancelling an order just confirmed by staff)
  IF p_expected_status IS NOT NULL AND v_old_status IS DISTINCT FROM p_expected_status THEN
    RAISE EXCEPTION 'invalid_status_transition' USING ERRCODE = 'P0001';
  END IF;

  IF v_is_service THEN
    v_actor := p_actor_id;
    v_source := CASE
      WHEN p_source IN ('web', 'admin', 'telegram_bot', 'system') THEN p_source
      ELSE 'system'
    END;
  ELSE
    -- Prevent authenticated staff from spoofing actor or source
    v_actor := auth.uid();
    v_source := 'admin';
  END IF;

  IF v_old_status = p_new_status THEN
    RETURN jsonb_build_object(
      'order_id', p_order_id,
      'old_status', v_old_status::text,
      'new_status', p_new_status::text,
      'changed', false
    );
  END IF;

  PERFORM set_config('app.change_source', v_source, true);
  PERFORM set_config('app.change_actor_id', coalesce(v_actor::text, ''), true);
  PERFORM set_config('app.change_note', coalesce(p_note, ''), true);

  UPDATE public.orders
  SET status = p_new_status
  WHERE id = p_order_id;

  -- Record in admin_audit_log ONLY for verified staff actions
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

REVOKE ALL ON FUNCTION public.set_order_status_with_audit(
  UUID,
  public.order_status,
  TEXT,
  UUID,
  TEXT,
  public.order_status,
  BOOLEAN
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.set_order_status_with_audit(
  UUID,
  public.order_status,
  TEXT,
  UUID,
  TEXT,
  public.order_status,
  BOOLEAN
) TO authenticated, service_role;

----------------------------
-- 2. Atomic OTP failure counter (service_role only)
----------------------------
CREATE OR REPLACE FUNCTION public.record_sms_otp_failure(p_otp_id UUID)
RETURNS TABLE (attempts INTEGER, max_attempts INTEGER, status TEXT)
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

  RETURN QUERY
  UPDATE public.sms_otp_codes AS o
  SET
    attempts = o.attempts + 1,
    status = CASE WHEN o.attempts + 1 >= o.max_attempts THEN 'blocked' ELSE 'pending' END
  WHERE o.id = p_otp_id
    AND o.status = 'pending'
  RETURNING o.attempts, o.max_attempts, o.status;
END;
$$;

REVOKE ALL ON FUNCTION public.record_sms_otp_failure(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_sms_otp_failure(UUID) TO service_role;
