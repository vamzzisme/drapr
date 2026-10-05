-- Multi-piece try-on.
-- 1. The fitting room can stage an outer layer (jacket, coat) over the top.
-- 2. A try-on records the pieces its engine couldn't drape, so the app says so
--    instead of passing off a partial outfit, and the browser can add them later.
ALTER TABLE public.fitting_room_state
  ADD COLUMN IF NOT EXISTS outer_id uuid REFERENCES public.garments(id) ON DELETE SET NULL;

ALTER TABLE public.tryon_jobs
  ADD COLUMN IF NOT EXISTS skipped_garment_ids uuid[] NOT NULL DEFAULT '{}';
