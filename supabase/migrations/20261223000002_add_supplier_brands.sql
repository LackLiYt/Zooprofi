-- Zooprofi: Add supplier brands from price list & promotions files + UK/EN aliases
-- Idempotent migration (safe to re-run).

INSERT INTO public.brands (name, slug, is_active) VALUES
  ('Farmina', 'farmina', true),
  ('PetImpex', 'petimpex', true),
  ('Monge', 'monge', true),
  ('Gemon', 'gemon', true),
  ('Simba', 'simba', true),
  ('Mavsy', 'mavsy', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.product_aliases (entity_type, raw_text, brand_id)
SELECT 'brand', v.alias, b.id
FROM (VALUES
  ('фарміна', 'farmina'),
  ('фармина', 'farmina'),
  ('farmina', 'farmina'),
  ('петімпекс', 'petimpex'),
  ('петимпекс', 'petimpex'),
  ('petimpex', 'petimpex'),
  ('монж', 'monge'),
  ('monge', 'monge'),
  ('гемон', 'gemon'),
  ('gemon', 'gemon'),
  ('сімба', 'simba'),
  ('симба', 'simba'),
  ('simba', 'simba'),
  ('мавсі', 'mavsy'),
  ('mavsy', 'mavsy')
) AS v(alias, slug)
JOIN public.brands b ON b.slug = v.slug
ON CONFLICT (entity_type, raw_text) DO NOTHING;
