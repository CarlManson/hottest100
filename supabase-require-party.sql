-- Every mate is always in at least one party
--
-- Run in the Supabase SQL Editor AFTER supabase-add-party-joining.sql and
-- supabase-add-restricted-links.sql, once the matching site version is live.
-- Safe to run more than once. Undo with supabase-remove-require-party.sql.
--
--   Adding     a new mate goes into a party in the same step (add_mate). A mate saved without one is refused.
--   Leaving    a mate can't be taken out of their only party.
--   Deleting   a party can't be deleted while it's the only party of someone in it.
--
-- Applies to everyone signed in on the site: Admin, Host and players. Deleting a mate still works, and
-- so does Archive & Reset (it clears the mates before the parties). The SQL Editor and the server
-- (players function, idle clean-up) aren't held to it. Hidden parties count as parties.
-- Changes no data: mates who are already in no party stay as they are.

BEGIN;

-- Adds a mate and puts them in a party, both or neither. Runs as the caller, so the usual rules on
-- family_members and group_members still decide who can add whom to what.
CREATE OR REPLACE FUNCTION public.add_mate(p_name TEXT, p_group UUID, p_is_me BOOLEAN DEFAULT false)
RETURNS UUID LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  new_id UUID := gen_random_uuid();
BEGIN
  IF p_group IS NULL THEN
    RAISE EXCEPTION 'Everyone needs to be in at least one party';
  END IF;
  INSERT INTO family_members (id, name, user_id)
    VALUES (new_id, p_name, CASE WHEN p_is_me THEN auth.uid() END);
  INSERT INTO group_members (group_id, family_member_id) VALUES (p_group, new_id);
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.add_mate(TEXT, UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_mate(TEXT, UUID, BOOLEAN) TO authenticated;

-- A new mate must be in a party by the time the save finishes (checked at the end, so add_mate can do both)
CREATE OR REPLACE FUNCTION public.require_party_for_new_mate()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.app_role() IS NOT NULL
    AND EXISTS (SELECT 1 FROM family_members WHERE id = NEW.id)
    AND NOT EXISTS (SELECT 1 FROM group_members WHERE family_member_id = NEW.id) THEN
    RAISE EXCEPTION 'Everyone needs to be in at least one party. Reload the page and choose one for %.', NEW.name;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS require_party_for_new_mate ON family_members;
CREATE CONSTRAINT TRIGGER require_party_for_new_mate AFTER INSERT ON family_members
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.require_party_for_new_mate();

-- Leaving a party, or a party being deleted: nobody still on the list can end up in none.
-- Mates being deleted are already gone from family_members here, so they never block anything.
CREATE OR REPLACE FUNCTION public.keep_mates_in_a_party()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  stranded TEXT[];
BEGIN
  IF public.app_role() IS NULL THEN
    RETURN NULL;
  END IF;
  -- One at a time per mate, so leaving two parties at once can't slip through
  PERFORM 1 FROM family_members WHERE id IN (SELECT family_member_id FROM gone) ORDER BY id FOR UPDATE;
  SELECT array_agg(m.name ORDER BY m.name) INTO stranded
  FROM family_members m
  WHERE m.id IN (SELECT family_member_id FROM gone)
    AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.family_member_id = m.id);
  IF stranded IS NOT NULL THEN
    RAISE EXCEPTION 'Everyone needs to be in at least one party, and this is the only one for %. Add them to another party first.',
      array_to_string(stranded[1:5], ', ')
      || CASE WHEN cardinality(stranded) > 5 THEN ' and ' || (cardinality(stranded) - 5) || ' more' ELSE '' END;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS keep_mates_in_a_party_delete ON group_members;
CREATE TRIGGER keep_mates_in_a_party_delete AFTER DELETE ON group_members
  REFERENCING OLD TABLE AS gone
  FOR EACH STATEMENT EXECUTE FUNCTION public.keep_mates_in_a_party();
DROP TRIGGER IF EXISTS keep_mates_in_a_party_update ON group_members;
CREATE TRIGGER keep_mates_in_a_party_update AFTER UPDATE ON group_members
  REFERENCING OLD TABLE AS gone
  FOR EACH STATEMENT EXECUTE FUNCTION public.keep_mates_in_a_party();

COMMIT;

-- Check: three rules should be listed, and mates_with_no_party should be 0
SELECT tgname FROM pg_trigger
WHERE tgname IN ('require_party_for_new_mate', 'keep_mates_in_a_party_delete', 'keep_mates_in_a_party_update') ORDER BY tgname;
SELECT COUNT(*) AS mates_with_no_party FROM family_members m
WHERE NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.family_member_id = m.id);
