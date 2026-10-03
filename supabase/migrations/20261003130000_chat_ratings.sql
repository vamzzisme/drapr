-- "Rate my outfit" now happens inside the stylist chat: the assistant's reply
-- links to the saved rating, which the chat renders as a rating card.
ALTER TABLE public.stylist_messages
  ADD COLUMN IF NOT EXISTS rating_id uuid REFERENCES public.outfit_ratings(id) ON DELETE SET NULL;
