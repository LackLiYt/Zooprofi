-- Zooprofi: Clerk becomes the sole auth provider; Supabase stays Postgres only.
-- Profiles get their own UUID default and link to Clerk users via clerk_user_id.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS clerk_user_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_clerk_user_id_unique
  ON public.profiles(clerk_user_id)
  WHERE clerk_user_id IS NOT NULL;

ALTER TABLE public.profiles
  ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Remove every dependency on auth.users so profiles and all user data can live without Supabase Auth.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conrelid::regclass AS tbl, conname
    FROM pg_constraint
    WHERE contype = 'f'
      AND confrelid = 'auth.users'::regclass
      AND connamespace = 'public'::regnamespace
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();
