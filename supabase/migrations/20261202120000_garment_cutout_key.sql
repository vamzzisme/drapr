-- The wardrobe shows the photo as added; the cut-out is only what the drape engine gets.
-- Rows that had their image swapped for a cut-out get the original back.
update public.garments
set image_key = original_key, original_key = image_key, thumb_key = null
where original_key is not null;
alter table public.garments rename column original_key to cutout_key;
