-- Zooprofi: Order Status History & Notification Outbox Log
-- Purely additive migration: preserves existing orders, checkout, and admin flows.

----------------------------
-- 1. Notification preference columns on public.profiles
----------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS telegram_notifications_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS telegram_promo_opt_in BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS telegram_staff_alerts BOOLEAN NOT NULL DEFAULT false;

-- Harden profile update trigger so non-staff cannot self-enable telegram_staff_alerts,
-- while allowing users to manage their own order/promo notification preferences.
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

  IF NEW.telegram_staff_alerts IS DISTINCT FROM OLD.telegram_staff_alerts
     AND NOT private.is_staff() THEN
    RAISE EXCEPTION 'Only staff can change staff alert preferences'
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
-- 2. Immutable Order Status History
----------------------------
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  old_status public.order_status,
  new_status public.order_status NOT NULL,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  source     TEXT NOT NULL DEFAULT 'system'
             CHECK (source IN ('web', 'admin', 'telegram_bot', 'system')),
  note       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order_created
  ON public.order_status_history(order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_status_history_changed_by
  ON public.order_status_history(changed_by)
  WHERE changed_by IS NOT NULL;

ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS order_status_history_select ON public.order_status_history;
CREATE POLICY order_status_history_select
  ON public.order_status_history
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = order_status_history.order_id
        AND o.user_id = (SELECT auth.uid())
    )
  );
-- No INSERT/UPDATE/DELETE policies for clients: append-only via trigger / service_role.

----------------------------
-- 3. Notification Outbox & Delivery Log
----------------------------
CREATE TABLE IF NOT EXISTS public.notification_log (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel           TEXT NOT NULL CHECK (channel IN ('telegram', 'sms')),
  event_type        TEXT NOT NULL,
  dedupe_key        TEXT UNIQUE,
  recipient_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  recipient_chat_id BIGINT,
  order_id          UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  payload           JSONB NOT NULL DEFAULT '{}'::jsonb,
  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts          INTEGER NOT NULL DEFAULT 0,
  last_error        TEXT,
  sent_at           TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_log_pending
  ON public.notification_log(status, created_at)
  WHERE status IN ('pending', 'failed');

CREATE INDEX IF NOT EXISTS idx_notification_log_order
  ON public.notification_log(order_id, created_at DESC)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notification_log_recipient
  ON public.notification_log(recipient_user_id, created_at DESC)
  WHERE recipient_user_id IS NOT NULL;

ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_log_select ON public.notification_log;
CREATE POLICY notification_log_select
  ON public.notification_log
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR recipient_user_id = (SELECT auth.uid())
  );
-- No INSERT/UPDATE/DELETE policies for clients: written only by triggers / service_role.

----------------------------
-- 4. Trigger on public.orders for history + customer Telegram outbox
----------------------------
CREATE OR REPLACE FUNCTION public.trg_orders_audit_and_notify_fn()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw_source TEXT := nullif(current_setting('app.change_source', true), '');
  v_raw_actor  TEXT := nullif(current_setting('app.change_actor_id', true), '');
  v_note       TEXT := nullif(current_setting('app.change_note', true), '');
  v_source     TEXT;
  v_actor      UUID;
  v_history_id BIGINT;
  v_tg_chat_id BIGINT;
  v_tg_enabled BOOLEAN;
BEGIN
  IF v_raw_source IN ('web', 'admin', 'telegram_bot', 'system') THEN
    v_source := v_raw_source;
  ELSIF TG_OP = 'INSERT' THEN
    v_source := 'web';
  ELSIF private.is_staff() THEN
    v_source := 'admin';
  ELSE
    v_source := CASE WHEN auth.uid() IS NOT NULL THEN 'web' ELSE 'system' END;
  END IF;

  BEGIN
    v_actor := COALESCE(v_raw_actor::uuid, auth.uid(), CASE WHEN TG_OP = 'INSERT' THEN NEW.user_id ELSE NULL END);
  EXCEPTION WHEN OTHERS THEN
    v_actor := auth.uid();
  END;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.order_status_history (
      order_id, old_status, new_status, changed_by, source, note
    ) VALUES (
      NEW.id, NULL, NEW.status, v_actor, v_source, COALESCE(v_note, 'Замовлення створено')
    )
    RETURNING id INTO v_history_id;

    IF NEW.user_id IS NOT NULL THEN
      SELECT p.telegram_user_id, p.telegram_notifications_enabled
      INTO v_tg_chat_id, v_tg_enabled
      FROM public.profiles p
      WHERE p.id = NEW.user_id;

      IF v_tg_chat_id IS NOT NULL AND COALESCE(v_tg_enabled, false) THEN
        INSERT INTO public.notification_log (
          channel, event_type, dedupe_key, recipient_user_id, recipient_chat_id, order_id, payload, status
        ) VALUES (
          'telegram',
          'order_created',
          'order_created:' || NEW.id::text,
          NEW.user_id,
          v_tg_chat_id,
          NEW.id,
          jsonb_build_object(
            'new_status', NEW.status::text,
            'total', NEW.total,
            'currency', NEW.currency
          ),
          'pending'
        )
        ON CONFLICT (dedupe_key) DO NOTHING;
      END IF;
    END IF;

  ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.order_status_history (
      order_id, old_status, new_status, changed_by, source, note
    ) VALUES (
      NEW.id, OLD.status, NEW.status, v_actor, v_source, v_note
    )
    RETURNING id INTO v_history_id;

    IF NEW.user_id IS NOT NULL THEN
      SELECT p.telegram_user_id, p.telegram_notifications_enabled
      INTO v_tg_chat_id, v_tg_enabled
      FROM public.profiles p
      WHERE p.id = NEW.user_id;

      IF v_tg_chat_id IS NOT NULL AND COALESCE(v_tg_enabled, false) THEN
        INSERT INTO public.notification_log (
          channel, event_type, dedupe_key, recipient_user_id, recipient_chat_id, order_id, payload, status
        ) VALUES (
          'telegram',
          'order_status_changed',
          'order_status:' || NEW.id::text || ':' || v_history_id::text,
          NEW.user_id,
          v_tg_chat_id,
          NEW.id,
          jsonb_build_object(
            'old_status', OLD.status::text,
            'new_status', NEW.status::text,
            'source', v_source,
            'note', v_note,
            'total', NEW.total,
            'currency', NEW.currency
          ),
          'pending'
        )
        ON CONFLICT (dedupe_key) DO NOTHING;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_orders_audit_and_notify_fn() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_orders_audit_and_notify ON public.orders;
CREATE TRIGGER trg_orders_audit_and_notify
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_orders_audit_and_notify_fn();

----------------------------
-- 5. Safe RPC for status transitions with explicit audit source
----------------------------
CREATE OR REPLACE FUNCTION public.set_order_status_with_audit(
  p_order_id   UUID,
  p_new_status public.order_status,
  p_source     TEXT DEFAULT 'admin',
  p_actor_id   UUID DEFAULT NULL,
  p_note       TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_service BOOLEAN := current_user IN ('postgres', 'supabase_admin')
                          OR coalesce(auth.role(), '') = 'service_role';
  v_actor      UUID;
  v_source     TEXT;
  v_old_status public.order_status;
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

  IF v_actor IS NOT NULL THEN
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

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'old_status', v_old_status::text,
    'new_status', p_new_status::text,
    'changed', true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_order_status_with_audit(UUID, public.order_status, TEXT, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_order_status_with_audit(UUID, public.order_status, TEXT, UUID, TEXT) TO authenticated, service_role;

----------------------------
-- 6. Annotate existing cancel_order RPC with audit context
----------------------------
CREATE OR REPLACE FUNCTION public.cancel_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_status  public.order_status;
BEGIN
  SELECT user_id, status INTO v_user_id, v_status
  FROM public.orders
  WHERE id = p_order_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'order_not_found';
  END IF;
  IF v_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'cannot_cancel';
  END IF;

  PERFORM set_config('app.change_source', 'web', true);
  PERFORM set_config('app.change_actor_id', auth.uid()::text, true);
  PERFORM set_config('app.change_note', 'Скасовано клієнтом на сайті', true);

  UPDATE public.orders SET status = 'cancelled' WHERE id = p_order_id;
END;
$$;
