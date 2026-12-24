-- Zooprofi: Telegram AI Support Tickets & Messages (OpenRouter + Human Escalation)
-- Purely additive migration following Supabase Postgres best practices.

----------------------------
-- 1. Support Tickets (max 1 active ticket per Telegram chat)
----------------------------
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_chat_id  BIGINT NOT NULL,
  telegram_user_id  BIGINT NOT NULL,
  telegram_username TEXT,
  user_id           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status            TEXT NOT NULL DEFAULT 'ai_active'
                    CHECK (status IN ('ai_active', 'waiting_human', 'human_active', 'closed')),
  assigned_to       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  subject           TEXT,
  escalation_reason TEXT,
  ai_turns          INTEGER NOT NULL DEFAULT 0 CHECK (ai_turns >= 0),
  last_message_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at         TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_support_tickets_active_chat
  ON public.support_tickets(telegram_chat_id)
  WHERE status IN ('ai_active', 'waiting_human', 'human_active');

CREATE INDEX IF NOT EXISTS idx_support_tickets_status_last
  ON public.support_tickets(status, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id
  ON public.support_tickets(user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned_to
  ON public.support_tickets(assigned_to)
  WHERE assigned_to IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_support_tickets_tg_user_created
  ON public.support_tickets(telegram_user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_support_tickets_updated_at ON public.support_tickets;
CREATE TRIGGER trg_support_tickets_updated_at
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_tickets_select ON public.support_tickets;
CREATE POLICY support_tickets_select
  ON public.support_tickets
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR user_id = (SELECT auth.uid())
  );

-- No client INSERT/UPDATE/DELETE policies: writes go strictly through server (service_role).

----------------------------
-- 2. Support Messages
----------------------------
CREATE TABLE IF NOT EXISTS public.support_messages (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id        UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  telegram_user_id BIGINT,
  sender_type      TEXT NOT NULL
                   CHECK (sender_type IN ('user', 'ai', 'agent', 'system')),
  sender_user_id   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  body             TEXT NOT NULL,
  model            TEXT,
  tokens_in        INTEGER,
  tokens_out       INTEGER,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_messages_ticket_created
  ON public.support_messages(ticket_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_support_messages_sender_user_id
  ON public.support_messages(sender_user_id)
  WHERE sender_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_support_messages_ai_rate_limit
  ON public.support_messages(telegram_user_id, created_at DESC)
  WHERE sender_type = 'ai' AND telegram_user_id IS NOT NULL;

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_messages_select ON public.support_messages;
CREATE POLICY support_messages_select
  ON public.support_messages
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_staff())
    OR EXISTS (
      SELECT 1
      FROM public.support_tickets t
      WHERE t.id = support_messages.ticket_id
        AND t.user_id = (SELECT auth.uid())
    )
  );

-- Tighten default grants: anon gets nothing; authenticated gets read-only subject to RLS.
REVOKE ALL ON public.support_tickets, public.support_messages FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.support_tickets, public.support_messages FROM authenticated;
GRANT SELECT ON public.support_tickets, public.support_messages TO authenticated;
