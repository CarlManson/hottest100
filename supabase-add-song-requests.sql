-- Let anyone signed in add a missing song from Mates & Picks, one at a time.
-- Run in the Supabase SQL Editor. Safe to run more than once. Undo at the bottom.
--
-- After this:
--   * Admin, Host and players can call add_song() to add ONE song. Bulk import, editing and
--     deleting songs stay Admin only (the "Admin can change songs" policy is unchanged).
--   * Players can only add songs before the countdown starts (same lock as their picks).
--   * add_song() refuses a song that's already in the list (case, spaces
--     and punctuation ignored; the app also catches near misses) and hands back the one that's there, so nobody double enters it.
--   * songs.added_by records which login added it (empty for the triple j catalogue).

BEGIN;

ALTER TABLE songs ADD COLUMN IF NOT EXISTS added_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.song_key(t TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT lower(regexp_replace(coalesce(t, ''), '[^[:alnum:]]+', '', 'g'))
$$;

CREATE OR REPLACE FUNCTION public.add_song(p_title TEXT, p_artist TEXT, p_is_australian BOOLEAN DEFAULT false)
RETURNS TABLE (id UUID, already_there BOOLEAN)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  who TEXT := public.app_role();
  t TEXT := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  a TEXT := btrim(regexp_replace(coalesce(p_artist, ''), '\s+', ' ', 'g'));
  song_id UUID;
BEGIN
  IF who IS NULL OR who NOT IN ('admin', 'host', 'player') THEN
    RAISE EXCEPTION 'Log in to add a song' USING ERRCODE = '42501';
  END IF;
  IF who = 'player' AND public.countdown_started() THEN
    RAISE EXCEPTION 'Songs are locked now the countdown has started' USING ERRCODE = '42501';
  END IF;
  IF length(t) < 1 OR length(a) < 1 THEN
    RAISE EXCEPTION 'Add the song title and the artist' USING ERRCODE = '22023';
  END IF;
  IF length(t) > 200 OR length(a) > 200 THEN
    RAISE EXCEPTION 'That title or artist is too long' USING ERRCODE = '22023';
  END IF;

  SELECT s.id INTO song_id FROM songs s
  WHERE public.song_key(s.title) = public.song_key(t)
    AND public.song_key(s.artist) = public.song_key(a)
  LIMIT 1;

  IF song_id IS NOT NULL THEN
    RETURN QUERY SELECT song_id, true;
    RETURN;
  END IF;

  INSERT INTO songs (title, artist, is_australian, added_by)
  VALUES (t, a, coalesce(p_is_australian, false), auth.uid())
  RETURNING songs.id INTO song_id;

  RETURN QUERY SELECT song_id, false;
END;
$$;

REVOKE ALL ON FUNCTION public.add_song(TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_song(TEXT, TEXT, BOOLEAN) TO authenticated;

COMMIT;

-- Undo:
-- DROP FUNCTION IF EXISTS public.add_song(TEXT, TEXT, BOOLEAN);
-- DROP FUNCTION IF EXISTS public.song_key(TEXT);
-- ALTER TABLE songs DROP COLUMN IF EXISTS added_by;
