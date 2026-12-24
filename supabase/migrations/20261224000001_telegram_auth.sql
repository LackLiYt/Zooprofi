-- Zooprofi: Telegram Bot Registration & Phone Verification
-- Purely additive migration: preserves existing email/password, Google OAuth, and guest checkout.

----------------------------
-- 1. Additive columns on public.profiles
----------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS telegram_user_id BIGINT,
  ADD COLUMN IF NOT EXISTS telegram_username TEXT,
  ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS phone_verified_via TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_phone_verified_via_chk'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_phone_verified_via_chk
      CHECK (phone_verified_via IS NULL OR phone_verified_via IN ('telegram', 'sms', 'manual'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_telegram_user_id_unique
  ON public.profiles(telegram_user_id)
  WHERE telegram_user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_verified_phone_unique
  ON public.profiles(phone)
  WHERE phone_verified_at IS NOT NULL AND phone IS NOT NULL;

----------------------------
-- 2. Security trigger: prevent spoofing phone verification from client
----------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_phone_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_role TEXT := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  -- Server-side service_role (and direct postgres migrations/SQL editor where claim role is empty) are allowed
  IF v_role = 'service_role' OR v_role = '' THEN
    RETURN NEW;
  END IF;

  -- Block clients from manually setting verification or telegram identity fields
  IF NEW.phone_verified_at IS DISTINCT FROM OLD.phone_verified_at
     OR NEW.phone_verified_via IS DISTINCT FROM OLD.phone_verified_via
     OR NEW.telegram_user_id IS DISTINCT FROM OLD.telegram_user_id
     OR NEW.telegram_username IS DISTINCT FROM OLD.telegram_username THEN
    -- Allow user to clear telegram link fields only via server route; block spoofing
    RAISE EXCEPTION 'Phone verification fields can only be updated by the server'
      USING ERRCODE = '42501';
  END IF;

  -- If user edits their phone number directly, clear prior verification badge automatically
  IF NEW.phone IS DISTINCT FROM OLD.phone THEN
    NEW.phone_verified_at := NULL;
    NEW.phone_verified_via := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_protect_phone_verification ON public.profiles;
CREATE TRIGGER trg_profiles_protect_phone_verification
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_phone_verification();

----------------------------
-- 3. Telegram Auth Tokens (server-only via service_role)
----------------------------
CREATE TABLE IF NOT EXISTS public.telegram_auth_tokens (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash          TEXT NOT NULL UNIQUE,
  purpose             TEXT NOT NULL
                      CHECK (purpose IN ('login', 'signup', 'verify_phone', 'link_account')),
  user_id             UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  status              TEXT NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'awaiting_contact', 'completed', 'consumed', 'expired', 'failed')),
  telegram_user_id    BIGINT,
  telegram_username   TEXT,
  telegram_first_name TEXT,
  telegram_last_name  TEXT,
  verified_phone      TEXT,
  redirect_to         TEXT NOT NULL DEFAULT '/',
  error_message       TEXT,
  expires_at          TIMESTAMPTZ NOT NULL,
  consumed_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tg_auth_tokens_tg_user
  ON public.telegram_auth_tokens(telegram_user_id, status)
  WHERE telegram_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tg_auth_tokens_expires
  ON public.telegram_auth_tokens(expires_at);

ALTER TABLE public.telegram_auth_tokens ENABLE ROW LEVEL SECURITY;
-- Intentionally NO policies for anon/authenticated: strictly service_role only.

----------------------------
-- 4. Webhook Update Deduplication (server-only via service_role)
----------------------------
CREATE TABLE IF NOT EXISTS public.telegram_processed_updates (
  update_id    BIGINT PRIMARY KEY,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.telegram_processed_updates ENABLE ROW LEVEL SECURITY;
-- Intentionally NO policies for anon/authenticated: strictly service_role only.

----------------------------
-- 5. Maintenance helper
----------------------------
CREATE OR REPLACE FUNCTION public.cleanup_expired_telegram_tokens()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted INTEGER := 0;
BEGIN
  IF coalesce(current_setting('request.jwt.claim.role', true), '') NOT IN ('service_role', '') THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.telegram_auth_tokens
  WHERE expires_at < now() - interval '1 hour';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  DELETE FROM public.telegram_processed_updates
  WHERE processed_at < now() - interval '7 days';

  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_telegram_tokens() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_telegram_tokens() TO service_role;
