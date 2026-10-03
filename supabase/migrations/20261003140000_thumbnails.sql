-- Small grid-sized copies of images (see src/lib/thumbnail.server.ts).
-- Null for images stored before thumbnails existed; those fall back to the
-- full image until the backfill creates one.
ALTER TABLE public.garments ADD COLUMN IF NOT EXISTS thumb_key text;
ALTER TABLE public.body_photos ADD COLUMN IF NOT EXISTS thumb_key text;
ALTER TABLE public.tryon_jobs ADD COLUMN IF NOT EXISTS thumb_key text;
