ALTER TYPE public.tryon_engine ADD VALUE IF NOT EXISTS 'gemini_byok';
ALTER TABLE public.closet_ai_keys ADD COLUMN IF NOT EXISTS gemini_key text;