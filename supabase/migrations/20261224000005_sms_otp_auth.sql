-- Zooprofi: SMS OTP Registration & Phone Verification
-- Strictly additive migration. Raw OTP codes are NEVER stored (HMAC-SHA256 hash only).

CREATE TABLE IF NOT EXISTS public.sms_otp_codes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone        TEXT NOT NULL,
  code_hash    TEXT NOT NULL,
  purpose      TEXT NOT NULL CHECK (purpose IN ('login', 'signup', 'verify_phone')),
  user_id      UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ip_hash      TEXT,
  attempts     INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'verified', 'expired', 'blocked')),
  expires_at   TIMESTAMPTZ NOT NULL,
  verified_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sms_otp_codes_phone_created
  ON public.sms_otp_codes(phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sms_otp_codes_ip_created
  ON public.sms_otp_codes(ip_hash, created_at DESC)
  WHERE ip_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sms_otp_codes_expires
  ON public.sms_otp_codes(expires_at);

CREATE INDEX IF NOT EXISTS idx_sms_otp_codes_user_id
  ON public.sms_otp_codes(user_id)
  WHERE user_id IS NOT NULL;

ALTER TABLE public.sms_otp_codes ENABLE ROW LEVEL SECURITY;
-- Intentionally NO policies for anon/authenticated: strictly service_role only.

----------------------------
-- Cleanup helper (service_role only)
----------------------------
CREATE OR REPLACE FUNCTION public.cleanup_expired_sms_otps()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted INTEGER := 0;
BEGIN
  IF NOT (
    current_user IN ('postgres', 'supabase_admin')
    OR coalesce(auth.role(), '') = 'service_role'
  ) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.sms_otp_codes
  WHERE expires_at < now() - interval '24 hours';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_sms_otps() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_sms_otps() TO service_role;
