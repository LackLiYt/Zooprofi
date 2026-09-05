-- Zooprofi: Progress bar + endowed progress effect

-- Add progress column to profiles (0-100, default 50 = endowed progress effect)
ALTER TABLE public.profiles ADD COLUMN progress INTEGER NOT NULL DEFAULT 50;

-- Comment
COMMENT ON COLUMN public.profiles.progress IS 'Progress bar percentage (0-100). Default 50 for endowed progress effect.';

-- Update existing profiles without progress value
UPDATE public.profiles SET progress = 50 WHERE progress IS NULL;