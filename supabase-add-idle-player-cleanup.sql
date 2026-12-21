-- Free up spots on limited join links: remove people who don't pick at least 2 songs
--
-- Run in the Supabase SQL Editor AFTER supabase-add-restricted-links.sql. Safe to run more than once.
-- Undo with supabase-remove-idle-player-cleanup.sql (it can't bring back anyone already removed).
--
-- Every 15 minutes, a player is removed (their login and their mates) when ALL of these are true:
--   * they joined with a link that limits how many mates they can add (max_mates under 10)
--   * they have fewer than 2 picks, counting all their mates (just a winner tip isn't enough)
--   * it's been 6 hours since they joined, last changed a pick or last added a mate
-- Their spot on the link opens up again, and they can rejoin with it (even with the same username).
--
-- It never touches Admin, Host, players from ordinary links, or players who joined before restricted
-- links. It does nothing once the countdown has started, or while there are no songs to pick from.
-- A login from before the last Archive & Reset with no mates is kept, so a reset doesn't clear everyone out.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Saving picks deletes them and adds them back, so for a moment someone with picks has none.
-- Remembering when their picks last changed (added or removed) keeps them safe if the clean-up runs right then.
ALTER TABLE player_access ADD COLUMN IF NOT EXISTS last_pick_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.note_player_pick()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE player_access SET last_pick_at = now()
  WHERE user_id IN (
    SELECT m.owner_id FROM changed_votes v JOIN family_members m ON m.id = v.family_member_id
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS note_player_pick ON votes;
CREATE TRIGGER note_player_pick AFTER INSERT ON votes
  REFERENCING NEW TABLE AS changed_votes
  FOR EACH STATEMENT EXECUTE FUNCTION public.note_player_pick();
DROP TRIGGER IF EXISTS note_player_unpick ON votes;
CREATE TRIGGER note_player_unpick AFTER DELETE ON votes
  REFERENCING OLD TABLE AS changed_votes
  FOR EACH STATEMENT EXECUTE FUNCTION public.note_player_pick();

-- People part way through before this was set up have no last pick time: they get 6 hours from now
UPDATE player_access a SET last_pick_at = now()
WHERE a.last_pick_at IS NULL AND EXISTS (
  SELECT 1 FROM votes v JOIN family_members m ON m.id = v.family_member_id WHERE m.owner_id = a.user_id
);

-- When a player on a limited link runs out of time to pick (NULL = never)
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

CREATE OR REPLACE FUNCTION public.remove_idle_players()
RETURNS INT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  idle UUID[];
BEGIN
  IF public.countdown_started() OR NOT EXISTS (SELECT 1 FROM songs) THEN
    RETURN 0;
  END IF;

  -- Locked first, so someone picking their first song right now is either seen or waited for
  PERFORM 1 FROM player_access WHERE max_mates < 10 FOR UPDATE;

  SELECT array_agg(a.user_id) INTO idle
  FROM player_access a
  JOIN user_roles r ON r.user_id = a.user_id AND r.role = 'player'
  WHERE public.player_picks_due(a.user_id) <= now()
    -- No mates at all: they took themselves off the list, unless Archive & Reset cleared it
    AND (EXISTS (SELECT 1 FROM family_members m WHERE m.owner_id = a.user_id)
      OR a.joined_at > COALESCE((SELECT MAX(archived_at) FROM archives), '-infinity'))
    AND (
      SELECT COUNT(*) FROM votes v JOIN family_members m ON m.id = v.family_member_id
      WHERE m.owner_id = a.user_id
    ) < 2;

  IF idle IS NULL THEN
    RETURN 0;
  END IF;

  DELETE FROM family_members WHERE owner_id = ANY(idle);
  -- Takes their user_roles and player_access rows with it, which frees the spot on the link
  DELETE FROM auth.users WHERE id = ANY(idle);
  RETURN cardinality(idle);
END;
$$;

-- Only the schedule (and the SQL Editor) can run these
REVOKE ALL ON FUNCTION public.remove_idle_players() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.player_picks_due(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.note_player_pick() FROM PUBLIC, anon, authenticated;

-- Tell the app the deadline, so Mates & Picks can warn them
CREATE OR REPLACE FUNCTION public.my_player_access()
RETURNS JSON LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'maxMates', public.player_max_mates(),
    'partyLocked', public.party_locked(),
    'homeGroupId', public.player_home_group(),
    'picksDueAt', public.player_picks_due(auth.uid())
  )
$$;

-- Same name = replaces the old schedule, so running this twice doesn't double it up
SELECT cron.schedule('remove-idle-players', '*/15 * * * *', 'SELECT public.remove_idle_players()');

COMMIT;

-- Check: one active job
SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'remove-idle-players';
