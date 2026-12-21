-- Stop the song list being flooded with songs added from Mates & Picks ("Can't find a song? Add it")
--
-- Run in the Supabase SQL Editor AFTER supabase-add-song-requests.sql and supabase-add-restricted-links.sql.
-- Safe to run more than once. Undo at the bottom.
--
--   * People on restricted join links can't add songs. Restricted = the link limits their mates
--     (max_mates under 10) or keeps them in its party.
--   * Every other player login can add 5 at most. Admin and Host have no limit.
--   * An added song nobody has picked or tipped for a day is removed (checked hourly, until the
--     countdown starts). Songs imported or added in Settings are never removed.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_cron;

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

-- The songs added from Mates & Picks, and when each was last in use. A separate table (server only),
-- so keeping it up to date doesn't make every open page reload the song list.
CREATE TABLE IF NOT EXISTS added_songs (
  song_id UUID PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE added_songs ENABLE ROW LEVEL SECURITY;
INSERT INTO added_songs (song_id) SELECT id FROM songs WHERE added_by IS NOT NULL ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.note_added_song()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO added_songs (song_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS note_added_song ON songs;
CREATE TRIGGER note_added_song AFTER INSERT ON songs
  FOR EACH ROW WHEN (NEW.added_by IS NOT NULL) EXECUTE FUNCTION public.note_added_song();

-- Saving picks deletes them and adds them back, so both restart a song's day. Without this, a song
-- could be removed in the moment between.
CREATE OR REPLACE FUNCTION public.note_added_song_use()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE added_songs SET last_used_at = now() WHERE song_id IN (SELECT song_id FROM changed_votes);
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS note_added_song_pick ON votes;
CREATE TRIGGER note_added_song_pick AFTER INSERT ON votes
  REFERENCING NEW TABLE AS changed_votes
  FOR EACH STATEMENT EXECUTE FUNCTION public.note_added_song_use();
DROP TRIGGER IF EXISTS note_added_song_unpick ON votes;
CREATE TRIGGER note_added_song_unpick AFTER DELETE ON votes
  REFERENCING OLD TABLE AS changed_votes
  FOR EACH STATEMENT EXECUTE FUNCTION public.note_added_song_use();

CREATE OR REPLACE FUNCTION public.remove_unused_added_songs()
RETURNS INT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  removed INT;
BEGIN
  IF public.countdown_started() THEN
    RETURN 0;
  END IF;
  -- Locked first, so a pick being saved right now is seen by the check below
  PERFORM 1 FROM songs WHERE id IN (
    SELECT song_id FROM added_songs WHERE last_used_at < now() - INTERVAL '1 day'
  ) FOR UPDATE;
  DELETE FROM songs s USING added_songs a
  WHERE a.song_id = s.id
    AND a.last_used_at < now() - INTERVAL '1 day'
    AND NOT EXISTS (SELECT 1 FROM votes v WHERE v.song_id = s.id)
    AND NOT EXISTS (SELECT 1 FROM family_members m WHERE m.winner_song_id = s.id);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;

REVOKE ALL ON FUNCTION public.remove_unused_added_songs() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.note_added_song() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.note_added_song_use() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule('remove-unused-added-songs', '5 * * * *', 'SELECT public.remove_unused_added_songs()');

COMMIT;

-- Check: one active job
SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'remove-unused-added-songs';

-- Undo:
-- SELECT cron.unschedule('remove-unused-added-songs');
-- DROP TRIGGER IF EXISTS guard_song_requests ON songs;
-- DROP TRIGGER IF EXISTS note_added_song ON songs;
-- DROP TRIGGER IF EXISTS note_added_song_pick ON votes;
-- DROP TRIGGER IF EXISTS note_added_song_unpick ON votes;
-- DROP FUNCTION IF EXISTS public.guard_song_requests(), public.note_added_song(),
--   public.note_added_song_use(), public.remove_unused_added_songs();
-- DROP TABLE IF EXISTS added_songs;
