-- When a closet's own AI key fails and Drapr's keys cover for it, the reason
-- is kept here so the app can tell the owner to replace their key.
ALTER TABLE public.closet_ai_keys
  ADD COLUMN IF NOT EXISTS key_issue text,
  ADD COLUMN IF NOT EXISTS key_issue_at timestamptz;
