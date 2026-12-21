-- Stop the song list being flooded: people on restricted join links can't add missing songs, and
-- every other player login can add 5 at most.
--
-- Run in the Supabase SQL Editor AFTER supabase-add-song-requests.sql and supabase-add-restricted-links.sql.
-- Safe to run more than once. Restricted = the link limits their mates (max_mates under 10) or keeps
-- them in its party. Admin and Host have no limit. Removing a song someone added gives them that go back.
-- Undo: DROP TRIGGER guard_song_requests ON songs; DROP FUNCTION guard_song_requests();

CREATE OR REPLACE FUNCTION public.guard_song_requests()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.app_role() = 'player' AND (public.player_max_mates() < 10 OR public.party_locked()) THEN
    RAISE EXCEPTION 'This login can''t add songs. Pick from the ones in the list.' USING ERRCODE = '42501';
  END IF;
  IF public.app_role() = 'player' THEN
    -- One add at a time per login, so a burst of requests can't slip past the count
    PERFORM pg_advisory_xact_lock(hashtext('add_song'), hashtext(auth.uid()::text));
    IF (SELECT COUNT(*) FROM songs WHERE added_by = auth.uid()) >= 5 THEN
      RAISE EXCEPTION 'You''ve added 5 songs, the most one login can. Ask whoever runs your Fairest 100 to add any more.' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_song_requests ON songs;
CREATE TRIGGER guard_song_requests BEFORE INSERT ON songs
  FOR EACH ROW EXECUTE FUNCTION public.guard_song_requests();
