-- Undo supabase-add-restricted-links.sql: every player back to 10 mates and any party.
-- Join links lose their mates / join limit / party lock settings.

BEGIN;

DROP POLICY IF EXISTS "Locked players only join their party" ON group_members;
DROP POLICY IF EXISTS "Locked players rejoin their party" ON group_members;
DROP POLICY IF EXISTS "Locked players don't change party members" ON group_members;
DROP POLICY IF EXISTS "Locked players don't leave their party" ON group_members;
DROP POLICY IF EXISTS "Locked players don't make parties" ON groups;
DROP POLICY IF EXISTS "Locked players don't change parties" ON groups;
DROP POLICY IF EXISTS "Locked players don't delete parties" ON groups;

-- Back to a flat 10 (supabase-harden-player-writes.sql)
CREATE OR REPLACE FUNCTION public.guard_player_mates()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    IF NEW.user_id IS DISTINCT FROM auth.uid() AND (
      SELECT COUNT(*) FROM family_members
      WHERE owner_id = auth.uid() AND user_id IS DISTINCT FROM auth.uid()
    ) >= 10 THEN
      RAISE EXCEPTION 'You can add up to 10 mates, plus yourself';
    END IF;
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

-- supabase-limit-song-requests.sql uses the functions below
DROP TRIGGER IF EXISTS guard_song_requests ON songs;
DROP FUNCTION IF EXISTS public.guard_song_requests();

DROP FUNCTION IF EXISTS public.my_player_access();
DROP FUNCTION IF EXISTS public.player_home_group();
DROP FUNCTION IF EXISTS public.party_locked();
DROP FUNCTION IF EXISTS public.player_max_mates();
DROP TABLE IF EXISTS player_access;

ALTER TABLE join_codes DROP COLUMN IF EXISTS party_locked;
ALTER TABLE join_codes DROP COLUMN IF EXISTS max_joins;
ALTER TABLE join_codes DROP COLUMN IF EXISTS max_mates;

COMMIT;
