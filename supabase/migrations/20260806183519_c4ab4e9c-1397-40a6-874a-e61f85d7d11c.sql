-- Ownership helper (security definer, avoids recursive policy lookups)
CREATE OR REPLACE FUNCTION public.owns_closet(_closet_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.closets c
    WHERE c.id = _closet_id
      AND c.user_id IS NOT NULL
      AND c.user_id = auth.uid()
  )
$$;

-- closets
GRANT SELECT, INSERT, UPDATE, DELETE ON public.closets TO authenticated;
CREATE POLICY "closets select own" ON public.closets FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "closets insert own" ON public.closets FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "closets update own" ON public.closets FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "closets delete own" ON public.closets FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- garments
GRANT SELECT, INSERT, UPDATE, DELETE ON public.garments TO authenticated;
CREATE POLICY "garments own" ON public.garments FOR ALL TO authenticated USING (public.owns_closet(closet_id)) WITH CHECK (public.owns_closet(closet_id));

-- outfits
GRANT SELECT, INSERT, UPDATE, DELETE ON public.outfits TO authenticated;
CREATE POLICY "outfits own" ON public.outfits FOR ALL TO authenticated USING (public.owns_closet(closet_id)) WITH CHECK (public.owns_closet(closet_id));

-- outfit_pieces (scoped through parent outfit)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.outfit_pieces TO authenticated;
CREATE POLICY "outfit pieces own" ON public.outfit_pieces FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.outfits o WHERE o.id = outfit_id AND public.owns_closet(o.closet_id)))
WITH CHECK (EXISTS (SELECT 1 FROM public.outfits o WHERE o.id = outfit_id AND public.owns_closet(o.closet_id)));

-- body_photos
GRANT SELECT, INSERT, UPDATE, DELETE ON public.body_photos TO authenticated;
CREATE POLICY "body photos own" ON public.body_photos FOR ALL TO authenticated USING (public.owns_closet(closet_id)) WITH CHECK (public.owns_closet(closet_id));

-- tryon_jobs
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tryon_jobs TO authenticated;
CREATE POLICY "tryon jobs own" ON public.tryon_jobs FOR ALL TO authenticated USING (public.owns_closet(closet_id)) WITH CHECK (public.owns_closet(closet_id));

-- closet_ai_keys intentionally stays service_role only (holds a plaintext provider key)
REVOKE ALL ON public.closet_ai_keys FROM authenticated, anon;

-- Storage: explicit service-role-only access on the private wardrobe bucket
CREATE POLICY "wardrobe service role read" ON storage.objects FOR SELECT TO service_role USING (bucket_id = 'wardrobe');
CREATE POLICY "wardrobe service role insert" ON storage.objects FOR INSERT TO service_role WITH CHECK (bucket_id = 'wardrobe');
CREATE POLICY "wardrobe service role update" ON storage.objects FOR UPDATE TO service_role USING (bucket_id = 'wardrobe') WITH CHECK (bucket_id = 'wardrobe');
CREATE POLICY "wardrobe service role delete" ON storage.objects FOR DELETE TO service_role USING (bucket_id = 'wardrobe');