-- "Rate my outfit" results: the rated photo plus the stylist's score and fixes.
CREATE TABLE IF NOT EXISTS public.outfit_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closet_id uuid NOT NULL REFERENCES public.closets(id) ON DELETE CASCADE,
  image_key text,
  note text,
  score smallint NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS outfit_ratings_closet_idx ON public.outfit_ratings (closet_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.outfit_ratings TO authenticated;
GRANT ALL ON public.outfit_ratings TO service_role;

ALTER TABLE public.outfit_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "outfit ratings own" ON public.outfit_ratings FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = outfit_ratings.closet_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = outfit_ratings.closet_id AND c.user_id = auth.uid()));

CREATE POLICY "outfit ratings service only" ON public.outfit_ratings FOR ALL TO service_role
USING (true) WITH CHECK (true);
