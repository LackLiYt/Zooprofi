-- Zooprofi: Pet roles + endowed progress

-- Add new enum value for pet owners
ALTER TYPE user_role ADD VALUE 'pet_owner';

-- Add pet_tier column for tracking progress-based tiers
ALTER TABLE public.profiles ADD COLUMN pet_tier TEXT;

-- Set default pet_tier based on progress
UPDATE public.profiles SET pet_tier = 'Novice' WHERE pet_tier IS NULL;