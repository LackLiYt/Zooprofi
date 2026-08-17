-- Zooprofi: Account profile fields + pets

-- profiles: split name fields + birth date
ALTER TABLE public.profiles
  ADD COLUMN first_name  TEXT,
  ADD COLUMN last_name   TEXT,
  ADD COLUMN middle_name TEXT,
  ADD COLUMN birth_date  DATE;

-- backfill first_name from full_name
UPDATE public.profiles
SET first_name = full_name
WHERE first_name IS NULL AND full_name IS NOT NULL;

-- split existing full_name into first_name/last_name
UPDATE public.profiles
SET
  first_name = split_part(full_name, ' ', 1),
  last_name  = nullif(split_part(full_name, ' ', 2), '')
WHERE full_name IS NOT NULL AND full_name <> first_name;

-- pets table
CREATE TABLE public.pets (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  species    TEXT NOT NULL DEFAULT 'other', -- 'cat','dog','other'
  breed      TEXT,
  gender     TEXT,
  birth_date DATE,
  details    JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_pets_user ON public.pets(user_id);

ALTER TABLE public.pets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pets_own" ON public.pets
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "pets_staff" ON public.pets
  FOR SELECT USING (auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('manager','admin')));

CREATE TRIGGER trg_pets_updated_at
  BEFORE UPDATE ON public.pets FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- handle_new_user: also store first_name
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, first_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
    COALESCE(NEW.raw_user_meta_data ->> 'first_name', NEW.raw_user_meta_data ->> 'full_name'),
    NEW.raw_user_meta_data ->> 'phone'
  );
  RETURN NEW;
END;
$$;