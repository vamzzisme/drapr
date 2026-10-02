-- Several stylist conversations per closet, each with its own title.
CREATE TABLE IF NOT EXISTS public.stylist_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  closet_id uuid NOT NULL REFERENCES public.closets(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New chat',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS stylist_chats_closet_idx ON public.stylist_chats (closet_id, updated_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.stylist_chats TO authenticated;
GRANT ALL ON public.stylist_chats TO service_role;

ALTER TABLE public.stylist_chats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "stylist chats own" ON public.stylist_chats FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = stylist_chats.closet_id AND c.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.closets c WHERE c.id = stylist_chats.closet_id AND c.user_id = auth.uid()));

CREATE POLICY "stylist chats service only" ON public.stylist_chats FOR ALL TO service_role
USING (true) WITH CHECK (true);

-- Messages now belong to a chat; deleting a chat deletes its messages.
ALTER TABLE public.stylist_messages
  ADD COLUMN IF NOT EXISTS chat_id uuid REFERENCES public.stylist_chats(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS stylist_messages_chat_idx ON public.stylist_messages (chat_id, created_at);

-- Messages from the single-chat version move into one chat per closet.
WITH orphans AS (
  SELECT closet_id, min(created_at) AS first_at, max(created_at) AS last_at
  FROM public.stylist_messages
  WHERE chat_id IS NULL
  GROUP BY closet_id
), created AS (
  INSERT INTO public.stylist_chats (closet_id, title, created_at, updated_at)
  SELECT closet_id, 'Earlier chat', first_at, last_at FROM orphans
  RETURNING id, closet_id
)
UPDATE public.stylist_messages m
SET chat_id = created.id
FROM created
WHERE m.closet_id = created.closet_id AND m.chat_id IS NULL;
