GRANT SELECT, INSERT, UPDATE, DELETE ON public.closet_ai_keys TO authenticated;
GRANT ALL ON public.closet_ai_keys TO service_role;

CREATE POLICY "ai keys own" ON public.closet_ai_keys
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_ai_keys.closet_id AND c.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_ai_keys.closet_id AND c.user_id = auth.uid()));