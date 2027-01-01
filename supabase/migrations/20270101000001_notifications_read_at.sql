-- Track when a user last viewed /account/communications so the header badge only counts new notifications.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS notifications_read_at TIMESTAMPTZ NOT NULL DEFAULT now();

COMMENT ON COLUMN public.profiles.notifications_read_at IS 'Timestamp when the user last viewed /account/communications; newer non-skipped notification_log rows show as unread in header.';
