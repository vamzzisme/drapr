ALTER TABLE public.tryon_jobs ADD COLUMN IF NOT EXISTS garment_ids uuid[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS public.stylist_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closet_id uuid NOT NULL REFERENCES public.closets(id) ON DELETE CASCADE,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS stylist_reports_closet_idx ON public.stylist_reports (closet_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.stylist_reports TO authenticated;
GRANT ALL ON public.stylist_reports TO service_role;

ALTER TABLE public.stylist_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "stylist reports own" ON public.stylist_reports FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = stylist_reports.closet_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = stylist_reports.closet_id AND c.user_id = auth.uid()));

CREATE POLICY "stylist reports service only" ON public.stylist_reports FOR ALL TO service_role
USING (true) WITH CHECK (true);