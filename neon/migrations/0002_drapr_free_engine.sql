-- Drapr Free: FLUX.2 [klein] 4B on Cloudflare Workers AI becomes the default engine.
-- Lovable AI is gone and the free Hugging Face Spaces are only a silent last fallback.
-- A new enum value can't be used in the transaction that adds it, so the data
-- change is in 0003.
ALTER TYPE public.tryon_engine ADD VALUE IF NOT EXISTS 'cloudflare_klein';
-- The code has offered gemini_shared (Drapr Studio) for a while, but the live
-- enum never had it; a Studio render would fail to save its job row.
ALTER TYPE public.tryon_engine ADD VALUE IF NOT EXISTS 'gemini_shared';
