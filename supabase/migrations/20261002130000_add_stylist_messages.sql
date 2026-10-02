-- The stylist chat: one running conversation per closet.
CREATE TABLE IF NOT EXISTS public.stylist_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closet_id uuid NOT NULL REFERENCES public.closets(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  image_key text,
  -- Wardrobe garment ids the assistant referred to, shown as thumbnails.
  garment_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS stylist_messages_closet_idx ON public.stylist_messages (closet_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.stylist_messages TO authenticated;
GRANT ALL ON public.stylist_messages TO service_role;

ALTER TABLE public.stylist_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "stylist messages own" ON public.stylist_messages FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = stylist_messages.closet_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = stylist_messages.closet_id AND c.user_id = auth.uid()));

CREATE POLICY "stylist messages service only" ON public.stylist_messages FOR ALL TO service_role
USING (true) WITH CHECK (true);
