--
-- PostgreSQL database dump
--

\restrict ExfKzigVMTytBcD6J0QqU90sKD8etDmzph6WQuSghfSXHyHymPO902v1MLDkB9b

-- Dumped from database version 17.6
-- Dumped by pg_dump version 18.7 (Debian 18.7-1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: app_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.app_role AS ENUM (
    'admin',
    'moderator',
    'user'
);


--
-- Name: feedback_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.feedback_kind AS ENUM (
    'bug',
    'feature',
    'design',
    'other'
);


--
-- Name: garment_category; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.garment_category AS ENUM (
    'tops',
    'bottoms',
    'dresses',
    'outerwear',
    'footwear',
    'caps',
    'eyewear',
    'bags',
    'jewellery',
    'watches',
    'accessories'
);


--
-- Name: garment_occasion; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.garment_occasion AS ENUM (
    'casual',
    'work',
    'formal',
    'party',
    'sport',
    'travel',
    'loungewear'
);


--
-- Name: garment_season; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.garment_season AS ENUM (
    'spring',
    'summer',
    'autumn',
    'winter',
    'all_season'
);


--
-- Name: tryon_engine; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.tryon_engine AS ENUM (
    'mock',
    'hf_spaces',
    'openai_byok',
    'lovable_ai',
    'gemini_byok'
);


--
-- Name: tryon_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.tryon_status AS ENUM (
    'queued',
    'running',
    'succeeded',
    'failed'
);


--
-- Name: delete_account(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_account(p_user uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF p_user IS NULL THEN
    RAISE EXCEPTION 'No account to delete';
  END IF;
  DELETE FROM public.closets WHERE user_id = p_user;
  DELETE FROM public.profiles WHERE user_id = p_user;
  DELETE FROM public.feedback WHERE user_id = p_user;
  DELETE FROM public.user_roles WHERE user_id = p_user;
  DELETE FROM neon_auth."user" WHERE id = p_user;
END;
$$;


--
-- Name: delete_my_account(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_my_account() RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT public.delete_account((auth.user_id())::uuid);
$$;


--
-- Name: get_shared_look(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_shared_look(p_slug text) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  WITH look AS (
    SELECT o.id, o.name, o.notes, o.shared_at, o.closet_id, o.hero_job_id, o.show_owner
    FROM outfits o
    WHERE p_slug IS NOT NULL AND o.share_slug = p_slug
    LIMIT 1
  ),
  pieces AS (
    SELECT op.position, g.id, g.name, g.brand, g.category, g.colour,
           g.image_key, g.thumb_key, g.image_url, g.source_url, g.retailer
    FROM look
    JOIN outfit_pieces op ON op.outfit_id = look.id
    JOIN garments g ON g.id = op.garment_id
  ),
  hero AS (
    SELECT j.result_key, j.result_url
    FROM look
    JOIN tryon_jobs j ON j.id = look.hero_job_id
    WHERE j.closet_id = look.closet_id AND j.status = 'succeeded'
    LIMIT 1
  ),
  owner AS (
    SELECT
      COALESCE(p.display_name, c.display_name) AS display_name,
      CASE WHEN p.avatar_url ~* '^https?://' THEN p.avatar_url END AS avatar_url
    FROM look
    JOIN closets c ON c.id = look.closet_id
    LEFT JOIN profiles p ON p.user_id = c.user_id
    WHERE look.show_owner
    LIMIT 1
  )
  SELECT jsonb_build_object(
    'name', look.name,
    'notes', look.notes,
    'sharedAt', look.shared_at,
    'owner', (SELECT to_jsonb(owner) FROM owner),
    'hero', (SELECT to_jsonb(hero) FROM hero),
    'pieces', COALESCE(
      (SELECT jsonb_agg(to_jsonb(pieces) - 'position' ORDER BY pieces.position) FROM pieces),
      '[]'::jsonb
    )
  )
  FROM look;
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.name,
    NEW.image
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;


--
-- Name: has_role(uuid, public.app_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;


--
-- Name: is_shared_look_image(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_shared_look_image(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT
    EXISTS (
      SELECT 1
      FROM garments g
      JOIN outfit_pieces op ON op.garment_id = g.id
      JOIN outfits o ON o.id = op.outfit_id
      WHERE (g.image_key = p_name OR g.thumb_key = p_name) AND o.share_slug IS NOT NULL
    )
    OR
    EXISTS (
      SELECT 1
      FROM tryon_jobs j
      JOIN outfits o ON o.hero_job_id = j.id AND o.closet_id = j.closet_id
      WHERE j.result_key = p_name
        AND j.status = 'succeeded'
        AND o.share_slug IS NOT NULL
    );
$$;


--
-- Name: touch_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.touch_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: body_photos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.body_photos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    closet_id uuid NOT NULL,
    label text,
    image_key text NOT NULL,
    image_url text,
    is_primary boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    thumb_key text
);


--
-- Name: closet_ai_keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.closet_ai_keys (
    closet_id uuid NOT NULL,
    openai_key text,
    preferred_engine public.tryon_engine DEFAULT 'hf_spaces'::public.tryon_engine NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    gemini_key text,
    key_issue text,
    key_issue_at timestamp with time zone,
    auto_delete_tryons boolean DEFAULT false NOT NULL,
    appearance_read boolean DEFAULT false NOT NULL,
    share_measurements boolean DEFAULT false NOT NULL
);


--
-- Name: closets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.closets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    display_name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: extension_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.extension_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    label text,
    token_hash text NOT NULL,
    last_used_at timestamp with time zone,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: feedback; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.feedback (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    closet_id uuid,
    user_id uuid,
    email text,
    kind public.feedback_kind DEFAULT 'bug'::public.feedback_kind NOT NULL,
    message text NOT NULL,
    page_path text,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: fitting_room_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fitting_room_state (
    closet_id uuid NOT NULL,
    photo_id uuid,
    top_id uuid,
    bottom_id uuid,
    accessory_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    outer_id uuid
);


--
-- Name: garments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.garments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    closet_id uuid NOT NULL,
    name text NOT NULL,
    brand text,
    category public.garment_category DEFAULT 'tops'::public.garment_category NOT NULL,
    colour text,
    season public.garment_season DEFAULT 'all_season'::public.garment_season NOT NULL,
    occasion public.garment_occasion DEFAULT 'casual'::public.garment_occasion NOT NULL,
    notes text,
    image_key text,
    image_url text,
    is_favourite boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    source_url text,
    retailer text,
    price numeric,
    currency text,
    size text,
    last_priced_at timestamp with time zone,
    acquisition text DEFAULT 'owned'::text NOT NULL,
    thumb_key text,
    CONSTRAINT garments_acquisition_check CHECK ((acquisition = ANY (ARRAY['owned'::text, 'wishlist'::text])))
);


--
-- Name: outfit_pieces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.outfit_pieces (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    outfit_id uuid NOT NULL,
    garment_id uuid NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: outfit_ratings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.outfit_ratings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    closet_id uuid NOT NULL,
    image_key text,
    note text,
    score smallint NOT NULL,
    payload jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: outfits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.outfits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    closet_id uuid NOT NULL,
    name text NOT NULL,
    notes text,
    is_favourite boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    share_slug text,
    shared_at timestamp with time zone,
    ai_rating jsonb,
    hero_job_id uuid,
    show_owner boolean DEFAULT false NOT NULL
);


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    display_name text,
    avatar_url text,
    height_cm numeric,
    weight_kg numeric,
    chest_cm numeric,
    waist_cm numeric,
    hips_cm numeric,
    shoe_size text,
    preferred_size text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: stylist_chats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stylist_chats (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    closet_id uuid NOT NULL,
    title text DEFAULT 'New chat'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: stylist_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stylist_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    closet_id uuid NOT NULL,
    role text NOT NULL,
    content text NOT NULL,
    image_key text,
    garment_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    chat_id uuid,
    rating_id uuid,
    CONSTRAINT stylist_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text])))
);


--
-- Name: stylist_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stylist_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    closet_id uuid NOT NULL,
    payload jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: tryon_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tryon_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    closet_id uuid NOT NULL,
    body_photo_id uuid,
    garment_id uuid,
    status public.tryon_status DEFAULT 'queued'::public.tryon_status NOT NULL,
    engine public.tryon_engine,
    attempted_engines text[] DEFAULT '{}'::text[] NOT NULL,
    result_key text,
    result_url text,
    error_message text,
    started_at timestamp with time zone,
    finished_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    is_saved boolean DEFAULT false NOT NULL,
    garment_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    ai_note text,
    engine_detail text,
    thumb_key text,
    skipped_garment_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL
);


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: body_photos body_photos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.body_photos
    ADD CONSTRAINT body_photos_pkey PRIMARY KEY (id);


--
-- Name: closet_ai_keys closet_ai_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.closet_ai_keys
    ADD CONSTRAINT closet_ai_keys_pkey PRIMARY KEY (closet_id);


--
-- Name: closets closets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.closets
    ADD CONSTRAINT closets_pkey PRIMARY KEY (id);


--
-- Name: extension_tokens extension_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.extension_tokens
    ADD CONSTRAINT extension_tokens_pkey PRIMARY KEY (id);


--
-- Name: extension_tokens extension_tokens_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.extension_tokens
    ADD CONSTRAINT extension_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: feedback feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feedback
    ADD CONSTRAINT feedback_pkey PRIMARY KEY (id);


--
-- Name: fitting_room_state fitting_room_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fitting_room_state
    ADD CONSTRAINT fitting_room_state_pkey PRIMARY KEY (closet_id);


--
-- Name: garments garments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.garments
    ADD CONSTRAINT garments_pkey PRIMARY KEY (id);


--
-- Name: outfit_pieces outfit_pieces_outfit_id_garment_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfit_pieces
    ADD CONSTRAINT outfit_pieces_outfit_id_garment_id_key UNIQUE (outfit_id, garment_id);


--
-- Name: outfit_pieces outfit_pieces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfit_pieces
    ADD CONSTRAINT outfit_pieces_pkey PRIMARY KEY (id);


--
-- Name: outfit_ratings outfit_ratings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfit_ratings
    ADD CONSTRAINT outfit_ratings_pkey PRIMARY KEY (id);


--
-- Name: outfits outfits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfits
    ADD CONSTRAINT outfits_pkey PRIMARY KEY (id);


--
-- Name: outfits outfits_share_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfits
    ADD CONSTRAINT outfits_share_slug_key UNIQUE (share_slug);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: profiles profiles_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_user_id_key UNIQUE (user_id);


--
-- Name: stylist_chats stylist_chats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stylist_chats
    ADD CONSTRAINT stylist_chats_pkey PRIMARY KEY (id);


--
-- Name: stylist_messages stylist_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stylist_messages
    ADD CONSTRAINT stylist_messages_pkey PRIMARY KEY (id);


--
-- Name: stylist_reports stylist_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stylist_reports
    ADD CONSTRAINT stylist_reports_pkey PRIMARY KEY (id);


--
-- Name: tryon_jobs tryon_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tryon_jobs
    ADD CONSTRAINT tryon_jobs_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_user_id_role_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);


--
-- Name: body_photos_closet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX body_photos_closet_idx ON public.body_photos USING btree (closet_id, created_at DESC);


--
-- Name: closets_user_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX closets_user_id_key ON public.closets USING btree (user_id) WHERE (user_id IS NOT NULL);


--
-- Name: extension_tokens_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX extension_tokens_user_id_idx ON public.extension_tokens USING btree (user_id);


--
-- Name: garments_closet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX garments_closet_idx ON public.garments USING btree (closet_id, created_at DESC);


--
-- Name: outfit_pieces_outfit_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX outfit_pieces_outfit_idx ON public.outfit_pieces USING btree (outfit_id, "position");


--
-- Name: outfit_ratings_closet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX outfit_ratings_closet_idx ON public.outfit_ratings USING btree (closet_id, created_at DESC);


--
-- Name: outfits_closet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX outfits_closet_idx ON public.outfits USING btree (closet_id, created_at DESC);


--
-- Name: outfits_share_slug_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX outfits_share_slug_idx ON public.outfits USING btree (share_slug) WHERE (share_slug IS NOT NULL);


--
-- Name: stylist_chats_closet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stylist_chats_closet_idx ON public.stylist_chats USING btree (closet_id, updated_at DESC);


--
-- Name: stylist_messages_chat_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stylist_messages_chat_idx ON public.stylist_messages USING btree (chat_id, created_at);


--
-- Name: stylist_messages_closet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stylist_messages_closet_idx ON public.stylist_messages USING btree (closet_id, created_at DESC);


--
-- Name: stylist_reports_closet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stylist_reports_closet_idx ON public.stylist_reports USING btree (closet_id, created_at DESC);


--
-- Name: tryon_jobs_closet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tryon_jobs_closet_idx ON public.tryon_jobs USING btree (closet_id, created_at DESC);


--
-- Name: body_photos body_photos_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER body_photos_touch BEFORE UPDATE ON public.body_photos FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: closet_ai_keys closet_ai_keys_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER closet_ai_keys_touch BEFORE UPDATE ON public.closet_ai_keys FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: closets closets_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER closets_touch BEFORE UPDATE ON public.closets FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: garments garments_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER garments_touch BEFORE UPDATE ON public.garments FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: outfits outfits_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER outfits_touch BEFORE UPDATE ON public.outfits FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: profiles profiles_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: tryon_jobs tryon_jobs_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tryon_jobs_touch BEFORE UPDATE ON public.tryon_jobs FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();


--
-- Name: body_photos body_photos_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.body_photos
    ADD CONSTRAINT body_photos_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: closet_ai_keys closet_ai_keys_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.closet_ai_keys
    ADD CONSTRAINT closet_ai_keys_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: closets closets_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.closets
    ADD CONSTRAINT closets_user_id_fkey FOREIGN KEY (user_id) REFERENCES neon_auth."user"(id) ON DELETE CASCADE NOT VALID;


--
-- Name: extension_tokens extension_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.extension_tokens
    ADD CONSTRAINT extension_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES neon_auth."user"(id) ON DELETE CASCADE;


--
-- Name: feedback feedback_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feedback
    ADD CONSTRAINT feedback_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE SET NULL;


--
-- Name: fitting_room_state fitting_room_state_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fitting_room_state
    ADD CONSTRAINT fitting_room_state_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: fitting_room_state fitting_room_state_outer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fitting_room_state
    ADD CONSTRAINT fitting_room_state_outer_id_fkey FOREIGN KEY (outer_id) REFERENCES public.garments(id) ON DELETE SET NULL;


--
-- Name: garments garments_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.garments
    ADD CONSTRAINT garments_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: outfit_pieces outfit_pieces_garment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfit_pieces
    ADD CONSTRAINT outfit_pieces_garment_id_fkey FOREIGN KEY (garment_id) REFERENCES public.garments(id) ON DELETE CASCADE;


--
-- Name: outfit_pieces outfit_pieces_outfit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfit_pieces
    ADD CONSTRAINT outfit_pieces_outfit_id_fkey FOREIGN KEY (outfit_id) REFERENCES public.outfits(id) ON DELETE CASCADE;


--
-- Name: outfit_ratings outfit_ratings_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfit_ratings
    ADD CONSTRAINT outfit_ratings_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: outfits outfits_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfits
    ADD CONSTRAINT outfits_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: outfits outfits_hero_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outfits
    ADD CONSTRAINT outfits_hero_job_id_fkey FOREIGN KEY (hero_job_id) REFERENCES public.tryon_jobs(id) ON DELETE SET NULL;


--
-- Name: profiles profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES neon_auth."user"(id) ON DELETE CASCADE NOT VALID;


--
-- Name: stylist_chats stylist_chats_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stylist_chats
    ADD CONSTRAINT stylist_chats_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: stylist_messages stylist_messages_chat_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stylist_messages
    ADD CONSTRAINT stylist_messages_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES public.stylist_chats(id) ON DELETE CASCADE;


--
-- Name: stylist_messages stylist_messages_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stylist_messages
    ADD CONSTRAINT stylist_messages_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: stylist_messages stylist_messages_rating_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stylist_messages
    ADD CONSTRAINT stylist_messages_rating_id_fkey FOREIGN KEY (rating_id) REFERENCES public.outfit_ratings(id) ON DELETE SET NULL;


--
-- Name: stylist_reports stylist_reports_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stylist_reports
    ADD CONSTRAINT stylist_reports_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: tryon_jobs tryon_jobs_body_photo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tryon_jobs
    ADD CONSTRAINT tryon_jobs_body_photo_id_fkey FOREIGN KEY (body_photo_id) REFERENCES public.body_photos(id) ON DELETE SET NULL;


--
-- Name: tryon_jobs tryon_jobs_closet_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tryon_jobs
    ADD CONSTRAINT tryon_jobs_closet_id_fkey FOREIGN KEY (closet_id) REFERENCES public.closets(id) ON DELETE CASCADE;


--
-- Name: tryon_jobs tryon_jobs_garment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tryon_jobs
    ADD CONSTRAINT tryon_jobs_garment_id_fkey FOREIGN KEY (garment_id) REFERENCES public.garments(id) ON DELETE SET NULL;


--
-- Name: fitting_room_state Owners manage their fitting room state; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Owners manage their fitting room state" ON public.fitting_room_state TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = fitting_room_state.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = fitting_room_state.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: closet_ai_keys ai keys own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "ai keys own" ON public.closet_ai_keys TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = closet_ai_keys.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = closet_ai_keys.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: closet_ai_keys ai keys service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: body_photos body photos own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "body photos own" ON public.body_photos TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = body_photos.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = body_photos.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: body_photos body photos service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: body_photos; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.body_photos ENABLE ROW LEVEL SECURITY;

--
-- Name: closet_ai_keys; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.closet_ai_keys ENABLE ROW LEVEL SECURITY;

--
-- Name: closets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.closets ENABLE ROW LEVEL SECURITY;

--
-- Name: closets closets delete own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "closets delete own" ON public.closets FOR DELETE TO authenticated USING (((auth.user_id())::uuid = user_id));


--
-- Name: closets closets insert own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "closets insert own" ON public.closets FOR INSERT TO authenticated WITH CHECK (((auth.user_id())::uuid = user_id));


--
-- Name: closets closets select own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "closets select own" ON public.closets FOR SELECT TO authenticated USING (((auth.user_id())::uuid = user_id));


--
-- Name: closets closets service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: closets closets update own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "closets update own" ON public.closets FOR UPDATE TO authenticated USING (((auth.user_id())::uuid = user_id)) WITH CHECK (((auth.user_id())::uuid = user_id));


--
-- Name: extension_tokens; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.extension_tokens ENABLE ROW LEVEL SECURITY;

--
-- Name: extension_tokens extension_tokens_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY extension_tokens_delete_own ON public.extension_tokens FOR DELETE TO authenticated USING ((user_id = (auth.user_id())::uuid));


--
-- Name: extension_tokens extension_tokens_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY extension_tokens_insert_own ON public.extension_tokens FOR INSERT TO authenticated WITH CHECK ((user_id = (auth.user_id())::uuid));


--
-- Name: extension_tokens extension_tokens_select_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY extension_tokens_select_own ON public.extension_tokens FOR SELECT TO authenticated USING ((user_id = (auth.user_id())::uuid));


--
-- Name: extension_tokens extension_tokens_update_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY extension_tokens_update_own ON public.extension_tokens FOR UPDATE TO authenticated USING ((user_id = (auth.user_id())::uuid)) WITH CHECK ((user_id = (auth.user_id())::uuid));


--
-- Name: feedback; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

--
-- Name: feedback feedback admins read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "feedback admins read" ON public.feedback FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.user_roles ur
  WHERE ((ur.user_id = (auth.user_id())::uuid) AND (ur.role = 'admin'::public.app_role)))));


--
-- Name: feedback feedback insert own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "feedback insert own" ON public.feedback FOR INSERT TO authenticated WITH CHECK (true);


--
-- Name: feedback feedback service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: fitting_room_state; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.fitting_room_state ENABLE ROW LEVEL SECURITY;

--
-- Name: garments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.garments ENABLE ROW LEVEL SECURITY;

--
-- Name: garments garments own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "garments own" ON public.garments TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = garments.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = garments.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: garments garments service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: outfit_pieces outfit pieces own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "outfit pieces own" ON public.outfit_pieces TO authenticated USING ((EXISTS ( SELECT 1
   FROM (public.outfits o
     JOIN public.closets c ON ((c.id = o.closet_id)))
  WHERE ((o.id = outfit_pieces.outfit_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM (public.outfits o
     JOIN public.closets c ON ((c.id = o.closet_id)))
  WHERE ((o.id = outfit_pieces.outfit_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: outfit_pieces outfit pieces service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: outfit_ratings outfit ratings own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "outfit ratings own" ON public.outfit_ratings TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = outfit_ratings.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = outfit_ratings.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: outfit_ratings outfit ratings service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: outfit_pieces; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.outfit_pieces ENABLE ROW LEVEL SECURITY;

--
-- Name: outfit_ratings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.outfit_ratings ENABLE ROW LEVEL SECURITY;

--
-- Name: outfits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.outfits ENABLE ROW LEVEL SECURITY;

--
-- Name: outfits outfits own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "outfits own" ON public.outfits TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = outfits.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = outfits.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: outfits outfits service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles profiles delete own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "profiles delete own" ON public.profiles FOR DELETE TO authenticated USING (((auth.user_id())::uuid = user_id));


--
-- Name: profiles profiles insert own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "profiles insert own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (((auth.user_id())::uuid = user_id));


--
-- Name: profiles profiles select own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "profiles select own" ON public.profiles FOR SELECT TO authenticated USING (((auth.user_id())::uuid = user_id));


--
-- Name: profiles profiles update own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated USING (((auth.user_id())::uuid = user_id)) WITH CHECK (((auth.user_id())::uuid = user_id));


--
-- Name: stylist_chats stylist chats own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "stylist chats own" ON public.stylist_chats TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = stylist_chats.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = stylist_chats.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: stylist_chats stylist chats service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: stylist_messages stylist messages own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "stylist messages own" ON public.stylist_messages TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = stylist_messages.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = stylist_messages.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: stylist_messages stylist messages service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: stylist_reports stylist reports own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "stylist reports own" ON public.stylist_reports TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = stylist_reports.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = stylist_reports.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: stylist_reports stylist reports service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: stylist_chats; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stylist_chats ENABLE ROW LEVEL SECURITY;

--
-- Name: stylist_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stylist_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: stylist_reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stylist_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: tryon_jobs tryon jobs own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tryon jobs own" ON public.tryon_jobs TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = tryon_jobs.closet_id) AND (c.user_id = (auth.user_id())::uuid))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.closets c
  WHERE ((c.id = tryon_jobs.closet_id) AND (c.user_id = (auth.user_id())::uuid)))));


--
-- Name: tryon_jobs tryon jobs service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: tryon_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tryon_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: user_roles user roles read own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "user roles read own" ON public.user_roles FOR SELECT TO authenticated USING (((auth.user_id())::uuid = user_id));


--
-- Name: user_roles user roles service only; Type: POLICY; Schema: public; Owner: -
--



--
-- Name: user_roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

\unrestrict ExfKzigVMTytBcD6J0QqU90sKD8etDmzph6WQuSghfSXHyHymPO902v1MLDkB9b


-- Neon doesn't allow triggers on neon_auth tables, so Supabase's "new user
-- gets a profile row" trigger is gone; the app creates the profile instead.
DROP FUNCTION public.handle_new_user();

-- Data API access. Supabase granted tables to its API roles and let RLS decide;
-- the same here. Anonymous visitors only get the shared-look reader.
GRANT USAGE ON SCHEMA public TO authenticated, anonymous;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_account(uuid) FROM authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_look(text) TO anonymous;
