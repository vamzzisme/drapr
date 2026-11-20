-- Privacy opt-ins (audit P12, P13). Both off by default.
-- appearance_read: the stylist reads colouring, face shape and build from the
--   client's photo. Turning it off forgets the read.
-- share_measurements: saved measurements are sent to the try-on engines.
ALTER TABLE public.closet_ai_keys
  ADD COLUMN IF NOT EXISTS appearance_read boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS share_measurements boolean NOT NULL DEFAULT false;

-- Nobody has opted in yet, so no appearance read is kept. A closet that turns
-- the read on gets a fresh one from its current photo.
UPDATE public.stylist_reports
  SET payload = jsonb_set(payload::jsonb, '{complexion}', 'null'::jsonb)
  WHERE payload::jsonb -> 'complexion' IS NOT NULL
    AND jsonb_typeof(payload::jsonb -> 'complexion') <> 'null';

-- One report per closet: keep only the newest.
DELETE FROM public.stylist_reports r
  USING public.stylist_reports newer
  WHERE newer.closet_id = r.closet_id
    AND (newer.created_at, newer.id) > (r.created_at, r.id);
