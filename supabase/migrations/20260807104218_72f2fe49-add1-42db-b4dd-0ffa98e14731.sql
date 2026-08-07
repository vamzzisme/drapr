CREATE TABLE public.fitting_room_state (
  closet_id UUID NOT NULL PRIMARY KEY REFERENCES public.closets(id) ON DELETE CASCADE,
  photo_id UUID,
  top_id UUID,
  bottom_id UUID,
  accessory_ids UUID[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fitting_room_state TO authenticated;
GRANT ALL ON public.fitting_room_state TO service_role;

ALTER TABLE public.fitting_room_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their fitting room state"
ON public.fitting_room_state FOR ALL
TO authenticated
USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = fitting_room_state.closet_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = fitting_room_state.closet_id AND c.user_id = auth.uid()));