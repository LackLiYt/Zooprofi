-- Revoke direct PostgREST/RPC execution on SECURITY DEFINER trigger functions
REVOKE ALL ON FUNCTION public.enforce_personal_promo_single_use() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.promote_pet_owner_on_pet_insert() FROM PUBLIC, anon, authenticated;
