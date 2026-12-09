-- A remix drapes new pieces onto a finished drape: base_job_id is the drape it
-- started from (its render is the photo), garment_ids holds both drapes' pieces.
ALTER TABLE public.tryon_jobs
  ADD COLUMN IF NOT EXISTS base_job_id uuid REFERENCES public.tryon_jobs(id) ON DELETE SET NULL;
