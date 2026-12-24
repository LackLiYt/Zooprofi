-- Each pet type has a safe classification fallback. Existing editable category
-- definitions are not replaced; these rows are also used for imported drafts.
INSERT INTO public.categories (name, slug, pet_type, is_active) VALUES
  ('Інші товари', 'pet-dog-other', 'dog', true),
  ('Інші товари', 'pet-cat-other', 'cat', true),
  ('Інші товари', 'pet-aquatic-other', 'aquatic', true),
  ('Інші товари', 'pet-bird-other', 'bird', true),
  ('Інші товари', 'pet-small-pet-other', 'small_pet', true),
  ('Інші товари', 'pet-reptile-other', 'reptile', true),
  ('Ласощі', 'cat-treats', 'cat', true)
ON CONFLICT (slug) DO NOTHING;
