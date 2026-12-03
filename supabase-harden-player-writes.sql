-- Tighter player rules (found in the pre-launch stress test, 3 Dec 2026)
--
-- Run in the Supabase SQL Editor. Safe to run more than once. Needs supabase-add-players.sql.
-- supabase-add-players.sql has the same functions, so new setups get this already.
--
-- After this, for player logins:
--   * a mate added once the countdown has started can't carry a winner tip (before, a new mate
--     could be added with the #1 already tipped, for the +50)
--   * mate and party names are capped at 60 characters
--   * a player can add themselves plus up to 10 other mates (was 10 in total)
-- And for everyone: two helper functions get a fixed search_path (Supabase security advisor).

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
    -- Themselves plus up to 10 others: their own mate (user_id = them) doesn't count
    IF NEW.user_id IS DISTINCT FROM auth.uid() AND (
      SELECT COUNT(*) FROM family_members
      WHERE owner_id = auth.uid() AND user_id IS DISTINCT FROM auth.uid()
    ) >= 10 THEN
      RAISE EXCEPTION 'You can add up to 10 mates, plus yourself';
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

CREATE OR REPLACE FUNCTION public.guard_player_groups()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.app_role() IS DISTINCT FROM 'player' THEN
    RETURN NEW;
  END IF;
  IF length(NEW.name) > 60 THEN
    RAISE EXCEPTION 'Party names can be up to 60 characters';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.owner_id := auth.uid();
  ELSE
    NEW.owner_id := OLD.owner_id;
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.update_member_profiles_updated_at() SET search_path = public;
ALTER FUNCTION public.song_key(TEXT) SET search_path = public;
