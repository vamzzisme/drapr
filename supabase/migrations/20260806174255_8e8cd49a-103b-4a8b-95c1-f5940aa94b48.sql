CREATE TYPE public.feedback_kind AS ENUM ('bug', 'feature', 'design', 'other');

CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closet_id uuid REFERENCES public.closets(id) ON DELETE SET NULL,
  user_id uuid,
  email text,
  kind public.feedback_kind NOT NULL DEFAULT 'bug',
  message text NOT NULL,
  page_path text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.feedback TO service_role;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "feedback service only" ON public.feedback FOR ALL TO service_role USING (true) WITH CHECK (true);