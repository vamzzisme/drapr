-- Tagging calls, counted toward the daily allowance (src/lib/allowance.server.ts).
-- Drapes and stylist messages are counted from their own tables.
CREATE TABLE IF NOT EXISTS public.ai_usage (
  id bigserial PRIMARY KEY,
  closet_id uuid NOT NULL REFERENCES public.closets(id) ON DELETE CASCADE,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_closet_day ON public.ai_usage (closet_id, created_at);
