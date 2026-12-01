-- Closets that picked a retired engine (Lovable AI, the free Spaces, Drapr
-- Studio, the mock) move to Drapr Free. Own-key choices stay; old try-on jobs
-- keep their engine label.
ALTER TABLE public.closet_ai_keys ALTER COLUMN preferred_engine SET DEFAULT 'cloudflare_klein';
UPDATE public.closet_ai_keys
  SET preferred_engine = 'cloudflare_klein'
  WHERE preferred_engine IN ('lovable_ai', 'hf_spaces', 'gemini_shared', 'mock');
