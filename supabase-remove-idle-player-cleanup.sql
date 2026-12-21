-- Undo supabase-add-idle-player-cleanup.sql: people on limited links are kept even with no picks.
-- Anyone already removed stays removed.

BEGIN;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'remove-idle-players';

-- Back to the version in supabase-add-restricted-links.sql
CREATE OR REPLACE FUNCTION public.my_player_access()
RETURNS JSON LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'maxMates', public.player_max_mates(),
    'partyLocked', public.party_locked(),
    'homeGroupId', public.player_home_group()
  )
$$;

DROP TRIGGER IF EXISTS note_player_pick ON votes;
DROP TRIGGER IF EXISTS note_player_unpick ON votes;
DROP FUNCTION IF EXISTS public.note_player_pick();
DROP FUNCTION IF EXISTS public.remove_idle_players();
DROP FUNCTION IF EXISTS public.player_picks_due(UUID);
ALTER TABLE player_access DROP COLUMN IF EXISTS last_pick_at;

COMMIT;
