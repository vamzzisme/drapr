CREATE POLICY "wardrobe owner read" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'wardrobe' AND (
    owner = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.garments g
      JOIN public.closets c ON c.id = g.closet_id
      WHERE c.user_id = auth.uid() AND g.image_key = storage.objects.name
    )
    OR EXISTS (
      SELECT 1 FROM public.body_photos b
      JOIN public.closets c ON c.id = b.closet_id
      WHERE c.user_id = auth.uid() AND b.image_key = storage.objects.name
    )
    OR EXISTS (
      SELECT 1 FROM public.tryon_jobs t
      JOIN public.closets c ON c.id = t.closet_id
      WHERE c.user_id = auth.uid() AND t.result_key = storage.objects.name
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid() AND p.avatar_url = storage.objects.name
    )
  )
);

CREATE POLICY "wardrobe owner insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'wardrobe' AND owner = auth.uid());

CREATE POLICY "wardrobe owner update" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'wardrobe' AND owner = auth.uid())
WITH CHECK (bucket_id = 'wardrobe' AND owner = auth.uid());

CREATE POLICY "wardrobe owner delete" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'wardrobe' AND owner = auth.uid());