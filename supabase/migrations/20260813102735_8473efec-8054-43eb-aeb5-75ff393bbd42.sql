CREATE TABLE public.extension_tokens (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX extension_tokens_user_id_idx ON public.extension_tokens (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.extension_tokens TO authenticated;
GRANT ALL ON public.extension_tokens TO service_role;

ALTER TABLE public.extension_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "extension_tokens_select_own" ON public.extension_tokens
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "extension_tokens_insert_own" ON public.extension_tokens
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "extension_tokens_update_own" ON public.extension_tokens
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "extension_tokens_delete_own" ON public.extension_tokens
  FOR DELETE TO authenticated USING (user_id = auth.uid());