-- Account deletion.
--
-- The app removes stored files first, then calls one of these to erase every
-- row and the auth user in one transaction. Closet children (garments, looks,
-- try-ons, chats, ratings, reports, keys, fitting-room state) cascade from
-- closets; extension tokens cascade from auth.users.

CREATE OR REPLACE FUNCTION public.delete_account(p_user uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user IS NULL THEN
    RAISE EXCEPTION 'No account to delete';
  END IF;
  DELETE FROM public.closets WHERE user_id = p_user;
  DELETE FROM public.profiles WHERE user_id = p_user;
  DELETE FROM public.feedback WHERE user_id = p_user;
  DELETE FROM public.user_roles WHERE user_id = p_user;
  DELETE FROM auth.users WHERE id = p_user;
END;
$$;

-- Server deploys holding the service-role key call delete_account directly.
REVOKE ALL ON FUNCTION public.delete_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_account(uuid) TO service_role;

-- Deploys without that key act as the signed-in user, who may only ever
-- delete themselves.
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.delete_account(auth.uid());
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;

-- A user removed from the dashboard takes their rows with them too. NOT VALID
-- skips checking rows that predate the constraint.
ALTER TABLE public.closets
  ADD CONSTRAINT closets_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
