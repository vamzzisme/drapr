-- Who a piece is cut for, and what the wearer mostly wears, so Try on can skip
-- pieces that won't drape well on them. Existing pieces start as "unisex".
ALTER TABLE public.garments
  ADD COLUMN IF NOT EXISTS fit_for text NOT NULL DEFAULT 'unisex'
  CHECK (fit_for IN ('men', 'women', 'unisex'));
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS dresses_as text NOT NULL DEFAULT 'any'
  CHECK (dresses_as IN ('men', 'women', 'any'));
