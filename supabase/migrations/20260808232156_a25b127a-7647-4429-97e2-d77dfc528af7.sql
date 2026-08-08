ALTER TABLE public.garments
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS retailer text,
  ADD COLUMN IF NOT EXISTS price numeric,
  ADD COLUMN IF NOT EXISTS currency text,
  ADD COLUMN IF NOT EXISTS size text,
  ADD COLUMN IF NOT EXISTS last_priced_at timestamptz,
  ADD COLUMN IF NOT EXISTS acquisition text NOT NULL DEFAULT 'owned';

ALTER TABLE public.garments
  ADD CONSTRAINT garments_acquisition_check CHECK (acquisition IN ('owned','wishlist'));

ALTER TABLE public.tryon_jobs
  ADD COLUMN IF NOT EXISTS ai_note text;