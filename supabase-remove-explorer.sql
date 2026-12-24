-- Undo supabase-add-explorer.sql: deletes everyone's Explorer list and puts the clean-up rules back.
-- Picks already sent from a list stay. The site hides Explorer once this has run.

BEGIN;

-- Back to the versions in supabase-add-idle-player-cleanup.sql and supabase-limit-song-requests.sql
CREATE OR REPLACE FUNCTION public.player_picks_due(player UUID)
RETURNS TIMESTAMPTZ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT GREATEST(
    a.joined_at,
    a.last_pick_at,
    (SELECT MAX(m.created_at) FROM family_members m WHERE m.owner_id = a.user_id)
  ) + INTERVAL '6 hours'
  FROM player_access a
  WHERE a.user_id = player AND a.max_mates < 10
$$;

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

DROP FUNCTION IF EXISTS public.save_explorer_list(UUID[], UUID[], INT);
DROP FUNCTION IF EXISTS public.save_explorer_list(UUID[], UUID[], INT, UUID[]);
DROP FUNCTION IF EXISTS public.set_mate_votes(UUID, UUID[]);
DROP FUNCTION IF EXISTS public.clear_explorer_lists();
DROP TABLE IF EXISTS explorer_lists;

COMMIT;

NOTIFY pgrst, 'reload schema';
