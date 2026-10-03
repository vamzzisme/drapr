-- Public read of ONE shared look by its slug.
--
-- Share pages are opened by visitors with no session, and deploys without the
-- service-role key (Vercel) can't read past RLS. This definer function returns
-- only the outfit whose share_slug matches, plus what its page needs - no table
-- policy changes, so nothing else becomes readable.
CREATE OR REPLACE FUNCTION public.get_shared_look(p_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH look AS (
    SELECT o.id, o.name, o.notes, o.shared_at, o.closet_id
    FROM outfits o
    WHERE p_slug IS NOT NULL AND o.share_slug = p_slug
    LIMIT 1
  ),
  pieces AS (
    SELECT op.position, g.id, g.name, g.brand, g.category, g.colour,
           g.image_key, g.image_url, g.source_url, g.retailer
    FROM look
    JOIN outfit_pieces op ON op.outfit_id = look.id
    JOIN garments g ON g.id = op.garment_id
  ),
  piece_ids AS (
    SELECT COALESCE(array_agg(id ORDER BY id), '{}'::uuid[]) AS ids FROM pieces
  ),
  -- The newest render of exactly this set of pieces, if there is one.
  hero AS (
    SELECT j.result_key, j.result_url
    FROM look, piece_ids, tryon_jobs j
    WHERE j.closet_id = look.closet_id
      AND j.status = 'succeeded'
      AND (SELECT array_agg(x ORDER BY x) FROM unnest(j.garment_ids) x) = piece_ids.ids
    ORDER BY j.created_at DESC
    LIMIT 1
  ),
  owner AS (
    SELECT COALESCE(p.display_name, c.display_name) AS display_name, p.avatar_url
    FROM look
    JOIN closets c ON c.id = look.closet_id
    LEFT JOIN profiles p ON p.user_id = c.user_id
    LIMIT 1
  )
  SELECT jsonb_build_object(
    'name', look.name,
    'notes', look.notes,
    'sharedAt', look.shared_at,
    'owner', (SELECT to_jsonb(owner) FROM owner),
    'hero', (SELECT to_jsonb(hero) FROM hero),
    'pieces', COALESCE(
      (SELECT jsonb_agg(to_jsonb(pieces) - 'position' ORDER BY pieces.position) FROM pieces),
      '[]'::jsonb
    )
  )
  FROM look;
$$;

REVOKE ALL ON FUNCTION public.get_shared_look(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_look(text) TO anon, authenticated, service_role;
