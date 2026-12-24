-- Explorer: each login's own private list of songs, ranked and cut down to ten
--
-- Run in the Supabase SQL Editor AFTER supabase-limit-song-requests.sql (and everything before it).
-- Safe to run more than once. Undo with supabase-remove-explorer.sql.
-- If you ever re-run supabase-add-idle-player-cleanup.sql or supabase-limit-song-requests.sql, run this again
-- afterwards: it replaces one function from each.
--
--   * explorer_lists: one row per login. Only that login can read it, and it's never sent to other screens.
--   * save_explorer_list: saves the list. Refuses once the countdown starts, and refuses to save over a newer
--     copy from another device (it hands that copy back instead).
--   * set_mate_votes: swaps a mate's picks in one go, so a dropped connection can't leave half of them.
--     The usual rules decide whose picks a login can change.
--   * Limited join links: with 10 or more songs in their list, someone keeps their spot for 48 hours after
--     they last changed it. The 2 picks within 6 hours rule still covers everyone else.
--   * A song added from Mates & Picks isn't cleaned up while it's in someone's list.

BEGIN;

CREATE TABLE IF NOT EXISTS explorer_lists (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Best first. The first ten are their ten
  song_ids UUID[] NOT NULL DEFAULT '{}',
  -- Cut from the list, but easy to put back
  cut_ids UUID[] NOT NULL DEFAULT '{}',
  version INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE explorer_lists ENABLE ROW LEVEL SECURITY;

-- Reading is your own only. There are no write rules: every write goes through the functions below
DROP POLICY IF EXISTS "People read their own list" ON explorer_lists;
CREATE POLICY "People read their own list" ON explorer_lists FOR SELECT TO authenticated
  USING (user_id = auth.uid());
REVOKE ALL ON explorer_lists FROM anon, authenticated;
GRANT SELECT ON explorer_lists TO authenticated;

-- Songs held at the number they're at (Song Explorer's locks)
ALTER TABLE explorer_lists ADD COLUMN IF NOT EXISTS locked_ids UUID[] NOT NULL DEFAULT '{}';
-- The version from before locks, which would clash with the one below
DROP FUNCTION IF EXISTS public.save_explorer_list(UUID[], UUID[], INT);

CREATE OR REPLACE FUNCTION public.save_explorer_list(p_songs UUID[], p_cut UUID[], p_version INT, p_locked UUID[] DEFAULT NULL)
RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  saved explorer_lists;
  keep UUID[];
  cut UUID[];
  locks UUID[];
BEGIN
  IF auth.uid() IS NULL OR public.app_role() IS NULL THEN
    RAISE EXCEPTION 'Log in to save your list' USING ERRCODE = '42501';
  END IF;
  IF public.countdown_started() THEN
    RAISE EXCEPTION 'Your list is locked: the countdown has started' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(cardinality(p_songs), 0) + COALESCE(cardinality(p_cut), 0) > 5000 THEN
    RAISE EXCEPTION 'That list is too long';
  END IF;

  -- Keep the order, once each, and only songs that still exist
  SELECT COALESCE(array_agg(id ORDER BY place), '{}') INTO keep FROM (
    SELECT t.id, MIN(t.place) AS place FROM unnest(p_songs) WITH ORDINALITY AS t(id, place)
    JOIN songs s ON s.id = t.id GROUP BY t.id
  ) x;
  SELECT COALESCE(array_agg(id ORDER BY place), '{}') INTO cut FROM (
    SELECT t.id, MIN(t.place) AS place FROM unnest(p_cut) WITH ORDINALITY AS t(id, place)
    JOIN songs s ON s.id = t.id WHERE t.id <> ALL (keep) GROUP BY t.id
  ) x;

  -- NULL = a page opened before locks existed, so whatever is locked stays locked
  SELECT COALESCE(array_agg(id ORDER BY place), '{}') INTO locks FROM (
    SELECT t.id, MIN(t.place) AS place
    FROM unnest(COALESCE(p_locked, (SELECT l.locked_ids FROM explorer_lists l WHERE l.user_id = auth.uid()))) WITH ORDINALITY AS t(id, place)
    WHERE t.id = ANY (keep) GROUP BY t.id
  ) x;

  -- Version 0 = this device has never seen a saved list
  INSERT INTO explorer_lists AS l (user_id, song_ids, cut_ids, locked_ids)
  VALUES (auth.uid(), keep, cut, locks)
  ON CONFLICT (user_id) DO UPDATE
    SET song_ids = EXCLUDED.song_ids, cut_ids = EXCLUDED.cut_ids, locked_ids = EXCLUDED.locked_ids, version = l.version + 1, updated_at = now()
    WHERE l.version = p_version
  RETURNING * INTO saved;

  IF saved.user_id IS NULL THEN
    SELECT * INTO saved FROM explorer_lists WHERE user_id = auth.uid();
    RETURN json_build_object('saved', false, 'version', saved.version, 'songs', saved.song_ids, 'cut', saved.cut_ids, 'locked', saved.locked_ids);
  END IF;
  RETURN json_build_object('saved', true, 'version', saved.version, 'songs', saved.song_ids, 'cut', saved.cut_ids, 'locked', saved.locked_ids);
END;
$$;
REVOKE ALL ON FUNCTION public.save_explorer_list(UUID[], UUID[], INT, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_explorer_list(UUID[], UUID[], INT, UUID[]) TO authenticated;

-- Not SECURITY DEFINER on purpose: the votes rules decide whose picks this login can change
CREATE OR REPLACE FUNCTION public.set_mate_votes(p_member UUID, p_songs UUID[])
RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF COALESCE(cardinality(p_songs), 0) NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Pick between 1 and 10 songs';
  END IF;
  DELETE FROM votes WHERE family_member_id = p_member;
  INSERT INTO votes (family_member_id, song_id, rank)
  SELECT p_member, t.id, t.place FROM unnest(p_songs) WITH ORDINALITY AS t(id, place);
END;
$$;
REVOKE ALL ON FUNCTION public.set_mate_votes(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_mate_votes(UUID, UUID[]) TO authenticated;

-- Archive & Reset (and Clear all data) empties everyone's list with the season's songs
CREATE OR REPLACE FUNCTION public.clear_explorer_lists()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.app_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Only the Admin can clear lists' USING ERRCODE = '42501';
  END IF;
  DELETE FROM explorer_lists WHERE true;
END;
$$;
REVOKE ALL ON FUNCTION public.clear_explorer_lists() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_explorer_lists() TO authenticated;

-- Same as supabase-add-idle-player-cleanup.sql, plus 48 hours from their last change for a list of 10 or more
CREATE OR REPLACE FUNCTION public.player_picks_due(player UUID)
RETURNS TIMESTAMPTZ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT GREATEST(
    GREATEST(
      a.joined_at,
      a.last_pick_at,
      (SELECT MAX(m.created_at) FROM family_members m WHERE m.owner_id = a.user_id)
    ) + INTERVAL '6 hours',
    -- Under 10, changing the list still restarts the 6 hours, so cutting down to 9 never costs someone their spot
    (SELECT l.updated_at + CASE WHEN cardinality(l.song_ids) >= 10 THEN INTERVAL '48 hours' ELSE INTERVAL '6 hours' END
      FROM explorer_lists l WHERE l.user_id = a.user_id)
  )
  FROM player_access a
  WHERE a.user_id = player AND a.max_mates < 10
$$;
REVOKE ALL ON FUNCTION public.player_picks_due(UUID) FROM PUBLIC, anon, authenticated;

-- Same as supabase-limit-song-requests.sql, but a song in someone's list counts as in use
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
    AND NOT EXISTS (SELECT 1 FROM family_members m WHERE m.winner_song_id = s.id)
    AND NOT EXISTS (SELECT 1 FROM explorer_lists l WHERE s.id = ANY (l.song_ids));
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;
REVOKE ALL ON FUNCTION public.remove_unused_added_songs() FROM PUBLIC, anon, authenticated;

COMMIT;

-- Tell the API about the new table and functions straight away
NOTIFY pgrst, 'reload schema';

-- Check: should say true, 3
SELECT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.explorer_lists'::regclass) AS list_is_private,
       (SELECT COUNT(*) FROM pg_proc WHERE proname IN ('save_explorer_list', 'set_mate_votes', 'clear_explorer_lists')) AS functions;
