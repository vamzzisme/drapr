-- Opt-in clean-up: when on, the daily retention purge deletes this closet's
-- unsaved try-ons once they are 30 days old. Off by default, so nothing a user
-- made disappears unless they chose it in Settings.
ALTER TABLE public.closet_ai_keys
  ADD COLUMN IF NOT EXISTS auto_delete_tryons boolean NOT NULL DEFAULT false;
