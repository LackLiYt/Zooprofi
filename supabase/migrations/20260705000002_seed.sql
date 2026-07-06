-- Seed data for development

INSERT INTO public.categories (name, slug, description, pet_type) VALUES
  ('Корм для котів', 'cat-food', 'Сухий та вологий корм для котів', 'cat'),
  ('Корм для собак', 'dog-food', 'Сухий та вологий корм для собак', 'dog'),
  ('Іграшки для котів', 'cat-toys', 'Іграшки для котів', 'cat'),
  ('Іграшки для собак', 'dog-toys', 'Іграшки для собак', 'dog'),
  ('Аксесуари для котів', 'cat-accessories', 'Миски, лежаки, кігтеточки', 'cat'),
  ('Аксесуари для собак', 'dog-accessories', 'Повідки, нашийники, лежаки', 'dog'),
  ('Грумінг', 'grooming', 'Шампуні, щітки, ножиці', NULL),
  ('Акваріумістика', 'aquarium', 'Корми та обладнання для риб', 'aquatic'),
  ('Товари для птахів', 'bird-supplies', 'Корми та клітки для птахів', 'bird'),
  ('Товари для гризунів', 'small-pet-supplies', 'Корми та аксесуари для гризунів', 'small_pet')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.brands (name, slug) VALUES
  ('Royal Canin', 'royal-canin'),
  ('Acana', 'acana'),
  ('Orijen', 'orijen'),
  ('Whiskas', 'whiskas'),
  ('Purina', 'purina'),
  ('Pedigree', 'pedigree'),
  ('Hills', 'hills'),
  ('Trixie', 'trixie'),
  ('Ferplast', 'ferplast'),
  ('Savic', 'savic')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.products (sku, name, slug, description, category_id, brand_id, price, stock_qty, attributes, is_active, source) VALUES
  ('RC-CAT-001', 'Royal Canin Sterilised 37', 'royal-canin-sterilised-37', 'Повнораціонний сухий корм для стерилізованих котів', 1, 1, 850.00, 50, '{"weight":"2kg","flavor":"курка","age":"дорослий"}', TRUE, 'manual'),
  ('RC-CAT-002', 'Royal Canin Kitten', 'royal-canin-kitten', 'Сухий корм для кошенят до 12 місяців', 1, 1, 720.00, 35, '{"weight":"1.5kg","flavor":"курка","age":"кошеня"}', TRUE, 'manual'),
  ('AC-DOG-001', 'Acana Classic Red', 'acana-classic-red', 'Сухий корм для собак з яловичиною', 2, 2, 1250.00, 25, '{"weight":"2kg","flavor":"яловичина","age":"дорослий"}', TRUE, 'manual'),
  ('AC-DOG-002', 'Acana Grasslands', 'acana-grasslands', 'Сухий корм для собак з ягням', 2, 2, 1350.00, 20, '{"weight":"2kg","flavor":"ягня","age":"дорослий"}', TRUE, 'manual'),
  ('WH-CAT-001', 'Whiskas сухий корм з куркою', 'whiskas-dry-chicken', 'Сухий корм для котів з куркою', 1, 4, 380.00, 100, '{"weight":"1kg","flavor":"курка","age":"дорослий"}', TRUE, 'manual'),
  ('PD-DOG-001', 'Pedigree Rodeo з яловичиною', 'pedigree-rodeo-beef', 'Палички для собак з яловичиною', 2, 6, 85.00, 200, '{"weight":"100g","flavor":"яловичина","age":"дорослий"}', TRUE, 'manual'),
  ('TRX-CAT-001', 'Trixie м'яч з дзвіночком', 'trixie-cat-ball-bell', 'Іграшка для котів м'яч із дзвіночком', 3, 8, 45.00, 150, '{"material":"пластик","sound":"дзвіночок"}', TRUE, 'manual'),
  ('TRX-DOG-001', 'Trixie гумовий м'яч', 'trixie-dog-rubber-ball', 'Гумовий м'яч для собак діаметр 6 см', 4, 8, 65.00, 120, '{"material":"гума","size":"6cm"}', TRUE, 'manual'),
  ('FRP-CAT-001', 'Ferplast кігтеточка', 'ferplast-cat-scratcher', 'Кігтеточка для котів з сизалем', 5, 9, 350.00, 30, '{"material":"сизаль","height":"60cm"}', TRUE, 'manual'),
  ('SVC-SP-001', 'Savic клітка для гризунів', 'savic-rodent-cage', 'Металева клітка для хом'яків та морських свинок', 10, 10, 1200.00, 10, '{"size":"60x40x30cm","material":"метал"}', TRUE, 'manual'),
  ('RC-DOG-001', 'Royal Canin Medium Adult', 'royal-canin-medium-adult', 'Корм для дорослих собак середніх порід', 2, 1, 980.00, 40, '{"weight":"3kg","flavor":"курка","age":"дорослий","breed_size":"medium"}', TRUE, 'manual'),
  ('HL-CAT-001', 'Hills Prescription Diet c/d', 'hills-cd-cat', 'Ветеринарна дієта для котів з проблемами сечовидільної системи', 1, 7, 1100.00, 15, '{"weight":"1.5kg","type":"ветеринарний","age":"дорослий"}', TRUE, 'manual')
ON CONFLICT (sku) DO NOTHING;
