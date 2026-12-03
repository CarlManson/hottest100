-- Player logins: each mate can have their own username + password (no emails)
--
-- Run AFTER supabase-add-roles.sql and supabase-lock-writes.sql. Safe to run more than once.
--
-- After this:
--   * A third role, 'player'. Player logins are made only by the `players` edge function
--     (Join screen, with the group's join code). Their address is username@players.fairest100.au,
--     made up and never emailed.
--   * family_members.owner_id: the login that controls a mate. user_id: set on the one mate that IS
--     that login. groups.owner_id: who made a party.
--   * A player can add, rename and delete their own mates (10 at most), change those mates' picks and
--     winner pick until the countdown starts, and make parties with anyone's mates in them. They can
--     change or delete only the parties they made.
--   * Admin and Host keep every right they had. Everyone can still read everything.
--
-- Undo with supabase-remove-players.sql.

BEGIN;

-- 1. The new role
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check CHECK (role IN ('admin', 'host', 'player'));

-- 2. Who owns what
ALTER TABLE family_members ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE family_members ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS family_members_user_id_key ON family_members(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS family_members_owner_id_idx ON family_members(owner_id);

ALTER TABLE groups ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- 3. The join code, readable only by the server (edge functions use the service role)
CREATE TABLE IF NOT EXISTS join_config (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  code TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE join_config ENABLE ROW LEVEL SECURITY;
INSERT INTO join_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Wrong join codes, so the Join screen can slow down guessing
CREATE TABLE IF NOT EXISTS join_attempts (
  id BIGSERIAL PRIMARY KEY,
  ip TEXT,
  at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE join_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS join_attempts_ip_at_idx ON join_attempts(ip, at);

-- 4. Helpers (SECURITY DEFINER so they can look past RLS; they only answer yes/no)
CREATE OR REPLACE FUNCTION public.owns_mate(member UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM family_members WHERE id = member AND owner_id = auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.owns_group(grp UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM groups WHERE id = grp AND owner_id = auth.uid())
$$;

-- Picks lock when the countdown date passes or the first result goes in (same rule as the app)
CREATE OR REPLACE FUNCTION public.countdown_started()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM countdown_results)
      OR COALESCE((
           SELECT (value #>> '{}')::timestamptz <= NOW()
           FROM app_settings
           WHERE key = 'countdown_date' AND jsonb_typeof(value) = 'string'
         ), false)
$$;

GRANT EXECUTE ON FUNCTION public.owns_mate(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owns_group(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.countdown_started() TO anon, authenticated;

-- 5. Players can't fake ownership, take over someone else's login link, or go past 10 mates.
--    They also can't change a winner pick once the countdown has started.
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

DROP TRIGGER IF EXISTS guard_player_groups ON groups;
CREATE TRIGGER guard_player_groups BEFORE INSERT OR UPDATE ON groups
  FOR EACH ROW EXECUTE FUNCTION public.guard_player_groups();

-- Whoever makes a mate or party owns it (Admin/Host can still set or change it)
ALTER TABLE family_members ALTER COLUMN owner_id SET DEFAULT auth.uid();
ALTER TABLE groups ALTER COLUMN owner_id SET DEFAULT auth.uid();

-- 6. Write rules for players. These sit beside the Admin/Host rules from supabase-lock-writes.sql
--    (a write is allowed if any rule allows it), so nothing changes for Admin or Host.
DROP POLICY IF EXISTS "Players add their own mates" ON family_members;
CREATE POLICY "Players add their own mates" ON family_members FOR INSERT TO authenticated
  WITH CHECK (public.app_role() = 'player' AND owner_id = auth.uid());
DROP POLICY IF EXISTS "Players change their own mates" ON family_members;
CREATE POLICY "Players change their own mates" ON family_members FOR UPDATE TO authenticated
  USING (public.app_role() = 'player' AND owner_id = auth.uid())
  WITH CHECK (public.app_role() = 'player' AND owner_id = auth.uid());
DROP POLICY IF EXISTS "Players delete their own mates" ON family_members;
CREATE POLICY "Players delete their own mates" ON family_members FOR DELETE TO authenticated
  USING (public.app_role() = 'player' AND owner_id = auth.uid());

DROP POLICY IF EXISTS "Players pick for their own mates" ON votes;
CREATE POLICY "Players pick for their own mates" ON votes FOR ALL TO authenticated
  USING (public.app_role() = 'player' AND public.owns_mate(family_member_id) AND NOT public.countdown_started())
  WITH CHECK (public.app_role() = 'player' AND public.owns_mate(family_member_id) AND NOT public.countdown_started());

DROP POLICY IF EXISTS "Players change their own mates' profiles" ON member_profiles;
CREATE POLICY "Players change their own mates' profiles" ON member_profiles FOR ALL TO authenticated
  USING (public.app_role() = 'player' AND public.owns_mate(family_member_id))
  WITH CHECK (public.app_role() = 'player' AND public.owns_mate(family_member_id));

DROP POLICY IF EXISTS "Players make parties" ON groups;
CREATE POLICY "Players make parties" ON groups FOR INSERT TO authenticated
  WITH CHECK (public.app_role() = 'player' AND owner_id = auth.uid());
DROP POLICY IF EXISTS "Players change their own parties" ON groups;
CREATE POLICY "Players change their own parties" ON groups FOR UPDATE TO authenticated
  USING (public.app_role() = 'player' AND owner_id = auth.uid())
  WITH CHECK (public.app_role() = 'player' AND owner_id = auth.uid());
DROP POLICY IF EXISTS "Players delete their own parties" ON groups;
CREATE POLICY "Players delete their own parties" ON groups FOR DELETE TO authenticated
  USING (public.app_role() = 'player' AND owner_id = auth.uid());

-- Anyone's mates can go in a party, but only the party's maker changes who's in it
DROP POLICY IF EXISTS "Players fill their own parties" ON group_members;
CREATE POLICY "Players fill their own parties" ON group_members FOR ALL TO authenticated
  USING (public.app_role() = 'player' AND public.owns_group(group_id))
  WITH CHECK (public.app_role() = 'player' AND public.owns_group(group_id));

COMMIT;

-- Check: the player rules should be listed
SELECT tablename, policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND policyname LIKE 'Players%' ORDER BY tablename, policyname;
