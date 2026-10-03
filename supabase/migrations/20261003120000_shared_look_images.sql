-- Let visitors with no session (share-page viewers, WhatsApp/iMessage link
-- crawlers) sign URLs for the images of SHARED looks - and nothing else.
-- Before this, storage reads were authenticated-only, so every image on a
-- shared look came back empty for anyone not signed in.

CREATE OR REPLACE FUNCTION public.is_shared_look_image(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    -- a piece in a shared look
    EXISTS (
      SELECT 1
      FROM garments g
      JOIN outfit_pieces op ON op.garment_id = g.id
      JOIN outfits o ON o.id = op.outfit_id
      WHERE g.image_key = p_name AND o.share_slug IS NOT NULL
    )
    OR
    -- the render shown as a shared look's hero: the pinned one, or one of exactly its pieces
    EXISTS (
      SELECT 1
      FROM tryon_jobs j
      JOIN outfits o ON o.closet_id = j.closet_id AND o.share_slug IS NOT NULL
      WHERE j.result_key = p_name
        AND j.status = 'succeeded'
        AND (
          o.hero_job_id = j.id
          OR (SELECT array_agg(x ORDER BY x) FROM unnest(j.garment_ids) x)
             = (SELECT array_agg(op.garment_id ORDER BY op.garment_id) FROM outfit_pieces op WHERE op.outfit_id = o.id)
        )
    );
$$;

REVOKE ALL ON FUNCTION public.is_shared_look_image(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_shared_look_image(text) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "wardrobe shared look images" ON storage.objects;
CREATE POLICY "wardrobe shared look images" ON storage.objects
  FOR SELECT TO anon
  USING (bucket_id = 'wardrobe' AND public.is_shared_look_image(name));
