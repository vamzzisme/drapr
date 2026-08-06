GRANT SELECT, INSERT, UPDATE, DELETE ON public.closets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.garments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.outfits TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.outfit_pieces TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.body_photos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tryon_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT ON public.feedback TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.closets, public.garments, public.outfits, public.outfit_pieces, public.body_photos, public.tryon_jobs, public.profiles, public.feedback, public.user_roles, public.closet_ai_keys TO service_role;

CREATE POLICY "feedback insert own" ON public.feedback
  FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY "wardrobe authenticated read" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'wardrobe');
CREATE POLICY "wardrobe authenticated insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'wardrobe');
CREATE POLICY "wardrobe authenticated update" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'wardrobe') WITH CHECK (bucket_id = 'wardrobe');
CREATE POLICY "wardrobe authenticated delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'wardrobe');