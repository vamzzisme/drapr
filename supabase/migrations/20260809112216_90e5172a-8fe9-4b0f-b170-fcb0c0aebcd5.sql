DROP POLICY IF EXISTS "wardrobe authenticated read" ON storage.objects;
DROP POLICY IF EXISTS "wardrobe authenticated insert" ON storage.objects;
DROP POLICY IF EXISTS "wardrobe authenticated update" ON storage.objects;
DROP POLICY IF EXISTS "wardrobe authenticated delete" ON storage.objects;

DROP POLICY IF EXISTS "feedback admins read" ON public.feedback;
CREATE POLICY "feedback admins read" ON public.feedback
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = auth.uid() AND ur.role = 'admin'::app_role
));

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM authenticated, anon, PUBLIC;