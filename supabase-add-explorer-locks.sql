-- Song Explorer: lock a song at its number in My list. Run once, after supabase-add-explorer.sql.
-- Safe to run twice. Nobody's list changes. New projects don't need it: supabase-add-explorer.sql includes it now.

BEGIN;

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

COMMIT;

-- Tells the API about the new column straight away
NOTIFY pgrst, 'reload schema';
