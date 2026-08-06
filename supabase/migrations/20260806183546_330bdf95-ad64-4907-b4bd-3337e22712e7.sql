DROP POLICY "garments own" ON public.garments;
DROP POLICY "outfits own" ON public.outfits;
DROP POLICY "outfit pieces own" ON public.outfit_pieces;
DROP POLICY "body photos own" ON public.body_photos;
DROP POLICY "tryon jobs own" ON public.tryon_jobs;

CREATE POLICY "garments own" ON public.garments FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_id AND c.user_id = auth.uid()));

CREATE POLICY "outfits own" ON public.outfits FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_id AND c.user_id = auth.uid()));

CREATE POLICY "outfit pieces own" ON public.outfit_pieces FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.outfits o JOIN public.closets c ON c.id = o.closet_id WHERE o.id = outfit_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.outfits o JOIN public.closets c ON c.id = o.closet_id WHERE o.id = outfit_id AND c.user_id = auth.uid()));

CREATE POLICY "body photos own" ON public.body_photos FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_id AND c.user_id = auth.uid()));

CREATE POLICY "tryon jobs own" ON public.tryon_jobs FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = closet_id AND c.user_id = auth.uid()));

DROP FUNCTION IF EXISTS public.owns_closet(uuid);