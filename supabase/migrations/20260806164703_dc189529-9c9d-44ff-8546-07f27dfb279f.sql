CREATE TYPE public.garment_category AS ENUM ('tops','bottoms','dresses','outerwear','footwear','caps','eyewear','bags','jewellery','watches','accessories');
CREATE TYPE public.garment_season AS ENUM ('spring','summer','autumn','winter','all_season');
CREATE TYPE public.garment_occasion AS ENUM ('casual','work','formal','party','sport','travel','loungewear');
CREATE TYPE public.tryon_status AS ENUM ('queued','running','succeeded','failed');
CREATE TYPE public.tryon_engine AS ENUM ('mock','hf_spaces','openai_byok');

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql SET search_path = public;

CREATE TABLE public.closets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.closets TO service_role;
ALTER TABLE public.closets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "closets service only" ON public.closets FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE TRIGGER closets_touch BEFORE UPDATE ON public.closets FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.garments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  closet_id UUID NOT NULL REFERENCES public.closets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand TEXT,
  category public.garment_category NOT NULL DEFAULT 'tops',
  colour TEXT,
  season public.garment_season NOT NULL DEFAULT 'all_season',
  occasion public.garment_occasion NOT NULL DEFAULT 'casual',
  notes TEXT,
  image_key TEXT,
  image_url TEXT,
  is_favourite BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.garments TO service_role;
ALTER TABLE public.garments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "garments service only" ON public.garments FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX garments_closet_idx ON public.garments(closet_id, created_at DESC);
CREATE TRIGGER garments_touch BEFORE UPDATE ON public.garments FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.body_photos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  closet_id UUID NOT NULL REFERENCES public.closets(id) ON DELETE CASCADE,
  label TEXT,
  image_key TEXT NOT NULL,
  image_url TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.body_photos TO service_role;
ALTER TABLE public.body_photos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "body photos service only" ON public.body_photos FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX body_photos_closet_idx ON public.body_photos(closet_id, created_at DESC);
CREATE TRIGGER body_photos_touch BEFORE UPDATE ON public.body_photos FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.outfits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  closet_id UUID NOT NULL REFERENCES public.closets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  notes TEXT,
  is_favourite BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.outfits TO service_role;
ALTER TABLE public.outfits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "outfits service only" ON public.outfits FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX outfits_closet_idx ON public.outfits(closet_id, created_at DESC);
CREATE TRIGGER outfits_touch BEFORE UPDATE ON public.outfits FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.outfit_pieces (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  outfit_id UUID NOT NULL REFERENCES public.outfits(id) ON DELETE CASCADE,
  garment_id UUID NOT NULL REFERENCES public.garments(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (outfit_id, garment_id)
);
GRANT ALL ON public.outfit_pieces TO service_role;
ALTER TABLE public.outfit_pieces ENABLE ROW LEVEL SECURITY;
CREATE POLICY "outfit pieces service only" ON public.outfit_pieces FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX outfit_pieces_outfit_idx ON public.outfit_pieces(outfit_id, position);

CREATE TABLE public.tryon_jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  closet_id UUID NOT NULL REFERENCES public.closets(id) ON DELETE CASCADE,
  body_photo_id UUID REFERENCES public.body_photos(id) ON DELETE SET NULL,
  garment_id UUID REFERENCES public.garments(id) ON DELETE SET NULL,
  status public.tryon_status NOT NULL DEFAULT 'queued',
  engine public.tryon_engine,
  attempted_engines TEXT[] NOT NULL DEFAULT '{}',
  result_key TEXT,
  result_url TEXT,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.tryon_jobs TO service_role;
ALTER TABLE public.tryon_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tryon jobs service only" ON public.tryon_jobs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX tryon_jobs_closet_idx ON public.tryon_jobs(closet_id, created_at DESC);
CREATE TRIGGER tryon_jobs_touch BEFORE UPDATE ON public.tryon_jobs FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.closet_ai_keys (
  closet_id UUID NOT NULL PRIMARY KEY REFERENCES public.closets(id) ON DELETE CASCADE,
  openai_key TEXT,
  preferred_engine public.tryon_engine NOT NULL DEFAULT 'hf_spaces',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.closet_ai_keys TO service_role;
ALTER TABLE public.closet_ai_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai keys service only" ON public.closet_ai_keys FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE TRIGGER closet_ai_keys_touch BEFORE UPDATE ON public.closet_ai_keys FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.closets (id, display_name) VALUES ('00000000-0000-4000-8000-000000000001', 'Atelier Demo');

INSERT INTO public.garments (closet_id, name, brand, category, colour, season, occasion, image_url, is_favourite) VALUES
('00000000-0000-4000-8000-000000000001','Oversized Wool Coat','MAISON NORD','outerwear','Camel','winter','work','https://images.unsplash.com/photo-1539533018447-63fcce2678e3?w=900&q=80',true),
('00000000-0000-4000-8000-000000000001','Silk Slip Dress','ANOUK','dresses','Ivory','summer','party','https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=900&q=80',false),
('00000000-0000-4000-8000-000000000001','Raw Denim Straight','KOJIMA','bottoms','Indigo','all_season','casual','https://images.unsplash.com/photo-1542272604-787c3835535d?w=900&q=80',true),
('00000000-0000-4000-8000-000000000001','Ribbed Knit Tee','STUDIO PLAIN','tops','Bone','spring','casual','https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=900&q=80',false),
('00000000-0000-4000-8000-000000000001','Leather Derby','ALTA','footwear','Black','autumn','formal','https://images.unsplash.com/photo-1614252369475-531eba835eb1?w=900&q=80',false),
('00000000-0000-4000-8000-000000000001','Structured Tote','LEDGER','bags','Tan','all_season','work','https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=900&q=80',false);

INSERT INTO public.outfits (id, closet_id, name, notes, is_favourite) VALUES
('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','Cold Open','Coat over knit, raw denim, derbies.',true);

INSERT INTO public.outfit_pieces (outfit_id, garment_id, position)
SELECT '00000000-0000-4000-8000-000000000002', g.id, ROW_NUMBER() OVER (ORDER BY g.created_at)
FROM public.garments g
WHERE g.closet_id = '00000000-0000-4000-8000-000000000001'
  AND g.name IN ('Oversized Wool Coat','Ribbed Knit Tee','Raw Denim Straight','Leather Derby');