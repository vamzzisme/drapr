-- Close-ups of a drape's extras (face, wrist, feet), cut from the wearer's own
-- body shot and draped in the browser flow, saved as one strip beside the render.
ALTER TABLE public.tryon_jobs ADD COLUMN IF NOT EXISTS detail_key text;
