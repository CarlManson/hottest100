-- Hidden parties: only the people in a party can see it and who's in it
--
-- Run in the Supabase SQL Editor AFTER supabase-add-restricted-links.sql. Safe to run more than once.
-- Undo with supabase-remove-hidden-parties.sql (every party goes back to being visible).
--
-- groups.hidden: switched on by the Admin or Host (Parties in the menu, or Mates & Picks). Then:
--   * The party, its mates, their picks, tips, pictures and AI write-ups are only handed out to logins
--     with a mate in the party, the login that made it, and the Admin and Host. Everyone else, and
--     anyone logged out (Home, TV mode, Cast, fairest100.au/tv), gets nothing back for them.
--   * A mate who is ALSO in a party that isn't hidden still shows there, and to everyone.
--   * A player always sees their own mates.
--   * Players can't hide parties, or put someone else's mate from a hidden party into another one.
--
-- These are RESTRICTIVE rules: they sit on top of "Anyone can read …" and only take away.

BEGIN;

ALTER TABLE groups ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT false;

-- Helpers live outside `public` so the API can't call them
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO anon, authenticated, service_role;

-- Hidden parties the caller is NOT in. Empty for Admin and Host.
CREATE OR REPLACE FUNCTION private.hidden_groups()
RETURNS UUID[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN COALESCE(public.app_role() IN ('admin', 'host'), false) THEN '{}'::uuid[]
  ELSE ARRAY(
    SELECT g.id FROM groups g
    WHERE g.hidden
      -- COALESCE: logged out (no uid) must never match a party with no owner
      AND NOT COALESCE(g.owner_id = auth.uid(), false)
      -- A player kept in their join link's party is always in it, even with no mate on the list right now
      AND NOT COALESCE(public.party_locked() AND g.id = public.player_home_group(), false)
      AND NOT EXISTS (
        SELECT 1 FROM group_members gm JOIN family_members m ON m.id = gm.family_member_id
        WHERE gm.group_id = g.id AND m.owner_id = auth.uid()
      )
  ) END
$$;

-- Mates the caller can't see: in a hidden party, and in no party the caller can see
CREATE OR REPLACE FUNCTION private.hidden_mates()
RETURNS UUID[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH unseen AS (SELECT private.hidden_groups() AS ids)
  SELECT ARRAY(
    SELECT DISTINCT gm.family_member_id
    FROM group_members gm JOIN family_members m ON m.id = gm.family_member_id, unseen
    WHERE gm.group_id = ANY (unseen.ids)
      AND NOT COALESCE(m.owner_id = auth.uid(), false)
      AND NOT EXISTS (
        SELECT 1 FROM group_members other
        WHERE other.family_member_id = gm.family_member_id AND NOT (other.group_id = ANY (unseen.ids))
      )
  )
$$;

CREATE OR REPLACE FUNCTION private.mate_in_hidden_group(member UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM group_members gm JOIN groups g ON g.id = gm.group_id
    WHERE gm.family_member_id = member AND g.hidden
  )
$$;

CREATE OR REPLACE FUNCTION private.group_hidden(grp UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM groups WHERE id = grp AND hidden)
$$;

GRANT EXECUTE ON FUNCTION private.hidden_groups(), private.hidden_mates(),
  private.mate_in_hidden_group(UUID), private.group_hidden(UUID) TO anon, authenticated, service_role;

-- Reading. "(SELECT …)" makes Postgres work the list out once per request, not once per row.
DROP POLICY IF EXISTS "Hidden parties stay hidden" ON groups;
CREATE POLICY "Hidden parties stay hidden" ON groups AS RESTRICTIVE FOR SELECT
  USING (NOT (id = ANY ((SELECT private.hidden_groups())::uuid[])));

DROP POLICY IF EXISTS "Hidden parties stay hidden" ON group_members;
CREATE POLICY "Hidden parties stay hidden" ON group_members AS RESTRICTIVE FOR SELECT
  USING (NOT (group_id = ANY ((SELECT private.hidden_groups())::uuid[])));

DROP POLICY IF EXISTS "Mates in hidden parties stay hidden" ON family_members;
CREATE POLICY "Mates in hidden parties stay hidden" ON family_members AS RESTRICTIVE FOR SELECT
  USING (NOT (id = ANY ((SELECT private.hidden_mates())::uuid[])));

DROP POLICY IF EXISTS "Mates in hidden parties stay hidden" ON votes;
CREATE POLICY "Mates in hidden parties stay hidden" ON votes AS RESTRICTIVE FOR SELECT
  USING (NOT (family_member_id = ANY ((SELECT private.hidden_mates())::uuid[])));

DROP POLICY IF EXISTS "Mates in hidden parties stay hidden" ON member_profiles;
CREATE POLICY "Mates in hidden parties stay hidden" ON member_profiles AS RESTRICTIVE FOR SELECT
  USING (NOT (family_member_id = ANY ((SELECT private.hidden_mates())::uuid[])));

-- Pictures can't be listed either (each one sits in a folder named after its mate)
DROP POLICY IF EXISTS "Mates in hidden parties stay hidden" ON storage.objects;
CREATE POLICY "Mates in hidden parties stay hidden" ON storage.objects AS RESTRICTIVE FOR SELECT
  USING (bucket_id <> 'avatars' OR NOT (split_part(name, '/', 1) = ANY ((SELECT private.hidden_mates())::text[])));

-- Writing: a player can't join a hidden party they aren't in, and can't pass on other people's
-- mates from a hidden party (or add them to one, which would hide them)
DROP POLICY IF EXISTS "Players keep hidden parties hidden" ON group_members;
CREATE POLICY "Players keep hidden parties hidden" ON group_members AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    public.app_role() IS DISTINCT FROM 'player'
    OR (
      NOT (group_id = ANY ((SELECT private.hidden_groups())::uuid[]))
      AND (
        public.owns_mate(family_member_id)
        OR NOT (private.group_hidden(group_id) OR private.mate_in_hidden_group(family_member_id))
      )
    )
  );

-- Only the Admin and Host flip the switch
CREATE OR REPLACE FUNCTION public.guard_hidden_groups()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.app_role() IS DISTINCT FROM 'player' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.hidden := false;
  ELSE
    NEW.hidden := OLD.hidden;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_hidden_groups ON groups;
CREATE TRIGGER guard_hidden_groups BEFORE INSERT OR UPDATE ON groups
  FOR EACH ROW EXECUTE FUNCTION public.guard_hidden_groups();

-- Live updates skip rows a screen isn't allowed to see, so a screen that's already open wouldn't hear
-- that something was just hidden. This one row changes whenever that happens, telling every open
-- screen to fetch mates and parties again. It says nothing about which party.
CREATE TABLE IF NOT EXISTS party_visibility (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO party_visibility (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE party_visibility ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read party_visibility" ON party_visibility;
CREATE POLICY "Anyone can read party_visibility" ON party_visibility FOR SELECT USING (true);
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE party_visibility;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.note_party_visibility()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  changed BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'groups' THEN
    IF TG_OP = 'DELETE' THEN
      changed := OLD.hidden;
    ELSE
      changed := NEW.hidden IS DISTINCT FROM OLD.hidden;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    changed := private.group_hidden(OLD.group_id) OR private.mate_in_hidden_group(OLD.family_member_id);
  ELSE
    changed := private.mate_in_hidden_group(NEW.family_member_id);
  END IF;
  IF changed THEN
    UPDATE party_visibility SET changed_at = clock_timestamp() WHERE id = 1;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS note_party_visibility ON groups;
CREATE TRIGGER note_party_visibility AFTER UPDATE OF hidden OR DELETE ON groups
  FOR EACH ROW EXECUTE FUNCTION public.note_party_visibility();
DROP TRIGGER IF EXISTS note_party_visibility ON group_members;
CREATE TRIGGER note_party_visibility AFTER INSERT OR DELETE ON group_members
  FOR EACH ROW EXECUTE FUNCTION public.note_party_visibility();

-- For the send-push function: mates to leave out of alerts that go to everyone
CREATE OR REPLACE FUNCTION public.mates_hidden_from_public()
RETURNS UUID[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.hidden_mates()
$$;
REVOKE ALL ON FUNCTION public.mates_hidden_from_public() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mates_hidden_from_public() TO service_role;
REVOKE ALL ON FUNCTION public.guard_hidden_groups(), public.note_party_visibility() FROM PUBLIC, anon, authenticated;

-- Archives are public, so Archive & Reset leaves hidden parties out of them and keeps the full
-- season here, where only the Admin and Host can read it
CREATE TABLE IF NOT EXISTS archive_private (
  archive_id UUID PRIMARY KEY REFERENCES archives(id) ON DELETE CASCADE,
  data JSONB NOT NULL
);
ALTER TABLE archive_private ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin and Host can read archive_private" ON archive_private;
CREATE POLICY "Admin and Host can read archive_private" ON archive_private FOR SELECT TO authenticated
  USING (public.app_role() IN ('admin', 'host'));
DROP POLICY IF EXISTS "Admin can change archive_private" ON archive_private;
CREATE POLICY "Admin can change archive_private" ON archive_private FOR ALL TO authenticated
  USING (public.app_role() = 'admin') WITH CHECK (public.app_role() = 'admin');

COMMIT;

-- Check: should say 7 rules, and 0 hidden parties the first time
SELECT
  (SELECT COUNT(*) FROM pg_policies WHERE policyname IN
    ('Hidden parties stay hidden', 'Mates in hidden parties stay hidden', 'Players keep hidden parties hidden')) AS rules,
  (SELECT COUNT(*) FROM groups WHERE hidden) AS hidden_parties;
