-- Zooprofi: Split signup name into first_name/last_name
-- Google OAuth and signup pass "First Last" as full_name.
-- Store only the first name as first_name, the rest as last_name.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  meta_name TEXT;
BEGIN
  meta_name := COALESCE(
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'name',
    ''
  );

  INSERT INTO public.profiles (id, full_name, first_name, last_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(meta_name, ''), NEW.email),
    COALESCE(
      NULLIF(NEW.raw_user_meta_data ->> 'first_name', ''),
      NULLIF(split_part(meta_name, ' ', 1), ''),
      NEW.email
    ),
    NULLIF(split_part(meta_name, ' ', 2), ''),
    NEW.raw_user_meta_data ->> 'phone'
  );
  RETURN NEW;
END;
$$;