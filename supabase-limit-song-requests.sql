-- People on restricted join links can't add missing songs, so a public link can't flood the song list.
--
-- Run in the Supabase SQL Editor AFTER supabase-add-song-requests.sql and supabase-add-restricted-links.sql.
-- Safe to run more than once. Restricted = the link limits their mates (max_mates under 10) or keeps
-- them in its party. Admin, Host and players from ordinary links can still add songs.
-- Undo: DROP TRIGGER guard_song_requests ON songs; DROP FUNCTION guard_song_requests();

CREATE OR REPLACE FUNCTION public.guard_song_requests()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.app_role() = 'player' AND (public.player_max_mates() < 10 OR public.party_locked()) THEN
    RAISE EXCEPTION 'This login can''t add songs. Pick from the ones in the list.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_song_requests ON songs;
CREATE TRIGGER guard_song_requests BEFORE INSERT ON songs
  FOR EACH ROW EXECUTE FUNCTION public.guard_song_requests();
