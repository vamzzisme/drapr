-- Shared looks only publish what the owner chose.
--
-- 1. The hero render is the one the owner pinned (hero_job_id) - never a
--    fallback to "the newest render of these pieces", which put a body photo
--    on a public page the owner never picked.
-- 2. The owner's name and avatar appear only when they opt in (show_owner),
--    and the avatar only when it is a real URL (uploads are stored as base64
--    data URLs - a face photo anyone could pull from the RPC).
-- 3. New accounts no longer get the email's local part as a display name.
-- 4. Piece thumbnails are shared too, so the page's small tiles load small files.

ALTER TABLE public.outfits
  ADD COLUMN IF NOT EXISTS show_owner boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.get_shared_look(p_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH look AS (
    SELECT o.id, o.name, o.notes, o.shared_at, o.closet_id, o.hero_job_id, o.show_owner
    FROM outfits o
    WHERE p_slug IS NOT NULL AND o.share_slug = p_slug
    LIMIT 1
  ),
  pieces AS (
    SELECT op.position, g.id, g.name, g.brand, g.category, g.colour,
           g.image_key, g.thumb_key, g.image_url, g.source_url, g.retailer
    FROM look
    JOIN outfit_pieces op ON op.outfit_id = look.id
    JOIN garments g ON g.id = op.garment_id
  ),
  hero AS (
    SELECT j.result_key, j.result_url
    FROM look
    JOIN tryon_jobs j ON j.id = look.hero_job_id
    WHERE j.closet_id = look.closet_id AND j.status = 'succeeded'
    LIMIT 1
  ),
  owner AS (
    SELECT
      COALESCE(p.display_name, c.display_name) AS display_name,
      CASE WHEN p.avatar_url ~* '^https?://' THEN p.avatar_url END AS avatar_url
    FROM look
    JOIN closets c ON c.id = look.closet_id
    LEFT JOIN profiles p ON p.user_id = c.user_id
    WHERE look.show_owner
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

-- Anonymous storage reads follow the same rule: garment images of shared
-- looks, and only the pinned hero render.
CREATE OR REPLACE FUNCTION public.is_shared_look_image(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    EXISTS (
      SELECT 1
      FROM garments g
      JOIN outfit_pieces op ON op.garment_id = g.id
      JOIN outfits o ON o.id = op.outfit_id
      WHERE (g.image_key = p_name OR g.thumb_key = p_name) AND o.share_slug IS NOT NULL
    )
    OR
    EXISTS (
      SELECT 1
      FROM tryon_jobs j
      JOIN outfits o ON o.hero_job_id = j.id AND o.closet_id = j.closet_id
      WHERE j.result_key = p_name
        AND j.status = 'succeeded'
        AND o.share_slug IS NOT NULL
    );
$$;

REVOKE ALL ON FUNCTION public.is_shared_look_image(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_shared_look_image(text) TO anon, authenticated, service_role;

-- Names come from the identity provider only, never from the email address.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Existing profiles whose name was only ever the email's local part.
UPDATE public.profiles p
SET display_name = NULL
FROM auth.users u
WHERE u.id = p.user_id
  AND p.display_name = split_part(u.email, '@', 1);
