-- Before a try-on, the browser cuts each piece out of its photo (garment only:
-- no model, no background) and that cut-out becomes the piece's image. The
-- photo it came from is kept here, so nothing the user uploaded is lost.
-- Not null also means "already cut out".
ALTER TABLE public.garments ADD COLUMN IF NOT EXISTS original_key text;
