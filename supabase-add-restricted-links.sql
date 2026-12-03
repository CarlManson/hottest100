-- Restricted join links (e.g. one shared on Facebook)
--
-- Run in the Supabase SQL Editor AFTER supabase-add-join-links.sql, supabase-add-party-joining.sql
-- and supabase-harden-player-writes.sql. Safe to run more than once.
-- Undo with supabase-remove-restricted-links.sql.
--
-- Each join link gets three settings (Settings → Players → Join links):
--   max_mates     how many mates people who join with it can add besides themselves (0 to 10, default 10)
--   max_joins     how many people can join with it (empty = no limit)
--   party_locked  people who join with it stay in the link's party: they can't join, leave or make
--                 other parties. The Admin (or Host) can still move their mates.
--
-- The rules are copied onto each player as they join (player_access), so removing the link later
-- doesn't free them. Changing a link's mates or party lock also changes it for everyone who joined
-- with it. Players who joined before this keep the old rules (10 mates, any party).

BEGIN;

ALTER TABLE join_codes ADD COLUMN IF NOT EXISTS max_mates INT NOT NULL DEFAULT 10 CHECK (max_mates BETWEEN 0 AND 10);
ALTER TABLE join_codes ADD COLUMN IF NOT EXISTS max_joins INT CHECK (max_joins IS NULL OR max_joins > 0);
ALTER TABLE join_codes ADD COLUMN IF NOT EXISTS party_locked BOOLEAN NOT NULL DEFAULT false;

-- One row per player who joined with a link. Server only (the players edge function uses the
-- service role); a player reads their own rules through my_player_access().
CREATE TABLE IF NOT EXISTS player_access (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  join_code TEXT,
  max_mates INT NOT NULL DEFAULT 10 CHECK (max_mates BETWEEN 0 AND 10),
  party_locked BOOLEAN NOT NULL DEFAULT false,
  -- The link's party when they joined: the one party a locked player can (re)join
  home_group_id UUID REFERENCES groups(id) ON DELETE SET NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE player_access ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS player_access_join_code_idx ON player_access(join_code);

-- Helpers (SECURITY DEFINER so they can read player_access; they only answer for the caller)
CREATE OR REPLACE FUNCTION public.player_max_mates()
RETURNS INT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT max_mates FROM player_access WHERE user_id = auth.uid()), 10)
$$;

CREATE OR REPLACE FUNCTION public.party_locked()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT party_locked FROM player_access WHERE user_id = auth.uid()), false)
$$;

CREATE OR REPLACE FUNCTION public.player_home_group()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT home_group_id FROM player_access WHERE user_id = auth.uid()
$$;

-- What the app reads to hide what a player can't use
CREATE OR REPLACE FUNCTION public.my_player_access()
RETURNS JSON LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'maxMates', public.player_max_mates(),
    'partyLocked', public.party_locked(),
    'homeGroupId', public.player_home_group()
  )
$$;

GRANT EXECUTE ON FUNCTION public.player_max_mates() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.party_locked() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.player_home_group() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_player_access() TO anon, authenticated;

-- Mates: the player's own limit instead of a flat 10 (same as supabase-harden-player-writes.sql otherwise)
CREATE OR REPLACE FUNCTION public.guard_player_mates()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  allowed INT;
BEGIN
  IF public.app_role() IS DISTINCT FROM 'player' THEN
    RETURN NEW;
  END IF;

  IF length(NEW.name) > 60 THEN
    RAISE EXCEPTION 'Names can be up to 60 characters';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.owner_id := auth.uid();
    IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
      NEW.user_id := NULL;
    END IF;
    -- Themselves plus up to their limit of others: their own mate (user_id = them) doesn't count
    allowed := public.player_max_mates();
    IF NEW.user_id IS DISTINCT FROM auth.uid() AND (
      SELECT COUNT(*) FROM family_members
      WHERE owner_id = auth.uid() AND user_id IS DISTINCT FROM auth.uid()
    ) >= allowed THEN
      IF allowed = 0 THEN
        RAISE EXCEPTION 'This login is just for you: it can''t add other mates';
      END IF;
      RAISE EXCEPTION 'You can add up to % mates, plus yourself', allowed;
    END IF;
    -- A mate added once the countdown is under way can't bring a winner tip with them
    IF public.countdown_started() THEN
      NEW.winner_song_id := NULL;
    END IF;
  ELSE
    NEW.owner_id := OLD.owner_id;
    NEW.user_id := OLD.user_id;
    IF NEW.winner_song_id IS DISTINCT FROM OLD.winner_song_id AND public.countdown_started() THEN
      RAISE EXCEPTION 'Picks are locked: the countdown has started';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_player_mates ON family_members;
CREATE TRIGGER guard_player_mates BEFORE INSERT OR UPDATE ON family_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_player_mates();

-- Parties: a locked player can only put their mates into their own link's party, and can't take
-- them out, or make, change or delete parties. RESTRICTIVE rules sit on top of the others
-- (every one must pass), and party_locked() is false for Admin, Host and other players.
DROP POLICY IF EXISTS "Locked players only join their party" ON group_members;
CREATE POLICY "Locked players only join their party" ON group_members AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT public.party_locked() OR group_id = public.player_home_group());
-- ...and can always put their own mates back into it, even once it's closed to everyone else
DROP POLICY IF EXISTS "Locked players rejoin their party" ON group_members;
CREATE POLICY "Locked players rejoin their party" ON group_members FOR INSERT TO authenticated
  WITH CHECK (public.app_role() = 'player' AND public.party_locked()
    AND group_id = public.player_home_group() AND public.owns_mate(family_member_id));
DROP POLICY IF EXISTS "Locked players don't change party members" ON group_members;
CREATE POLICY "Locked players don't change party members" ON group_members AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT public.party_locked());
DROP POLICY IF EXISTS "Locked players don't leave their party" ON group_members;
CREATE POLICY "Locked players don't leave their party" ON group_members AS RESTRICTIVE FOR DELETE TO authenticated
  USING (NOT public.party_locked());

DROP POLICY IF EXISTS "Locked players don't make parties" ON groups;
CREATE POLICY "Locked players don't make parties" ON groups AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT public.party_locked());
DROP POLICY IF EXISTS "Locked players don't change parties" ON groups;
CREATE POLICY "Locked players don't change parties" ON groups AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT public.party_locked());
DROP POLICY IF EXISTS "Locked players don't delete parties" ON groups;
CREATE POLICY "Locked players don't delete parties" ON groups AS RESTRICTIVE FOR DELETE TO authenticated
  USING (NOT public.party_locked());

COMMIT;

-- Check: three new join_codes columns, and seven "Locked players" rules
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'join_codes' AND column_name IN ('max_mates', 'max_joins', 'party_locked');
SELECT tablename, policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND policyname LIKE 'Locked players%' ORDER BY tablename, policyname;
