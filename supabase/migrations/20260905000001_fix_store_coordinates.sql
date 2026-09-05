-- Zooprofi: correct store coordinates (verified against OpenStreetMap buildings).
-- Previous pins were up to ~5 km off (Виговського, 100 and Червоної Калини, 62).

UPDATE public.locations SET lat = 49.83335049175873, lng = 24.035965094326585 WHERE city = 'Львів' AND sort_order = 1; -- пл. Петрушевича, 5
UPDATE public.locations SET lat = 49.8421110365502, lng = 24.017216404374498 WHERE city = 'Львів' AND sort_order = 2; -- Городоцька, 61
UPDATE public.locations SET lat = 49.81241150430244, lng = 23.977242646632185 WHERE city = 'Львів' AND sort_order = 3; -- Виговського, 100 (ТЦ «Вам»)
UPDATE public.locations SET lat = 49.79198667309117, lng = 24.05748358406061 WHERE city = 'Львів' AND sort_order = 4; -- Червоної Калини, 62 (ТЦ ВАМ)
