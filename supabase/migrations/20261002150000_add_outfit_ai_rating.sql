-- A saved Look's stylist rating: {score, verdict, works[], clashes[]}, written on request.
ALTER TABLE public.outfits ADD COLUMN IF NOT EXISTS ai_rating jsonb;
