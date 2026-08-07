ALTER TABLE public.outfits
  ADD COLUMN IF NOT EXISTS share_slug text UNIQUE,
  ADD COLUMN IF NOT EXISTS shared_at timestamp with time zone;

CREATE INDEX IF NOT EXISTS outfits_share_slug_idx ON public.outfits (share_slug) WHERE share_slug IS NOT NULL;