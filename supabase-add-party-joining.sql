-- Players can put their own mates into any open party, and take them out again
--
-- Run AFTER supabase-add-players.sql. Safe to run more than once.
--
-- Before this, only a party's maker (or Admin/Host) could change who's in it. After it, a signed-in
-- player can also add or remove the mates their login owns (themselves included) in any party.
-- They still can't touch anyone else's mates, rename or delete a party they didn't make.
--
-- groups.closed: a closed party can't be joined. Only its maker and the Admin/Host add mates to it.
-- Anyone can still take their own mates out of a closed party.
--
-- Undo with supabase-remove-players.sql (it drops these two rules too).

BEGIN;

ALTER TABLE groups ADD COLUMN IF NOT EXISTS closed BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.group_open(grp UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM groups WHERE id = grp AND NOT closed)
$$;
GRANT EXECUTE ON FUNCTION public.group_open(UUID) TO anon, authenticated;

DROP POLICY IF EXISTS "Players add their own mates to parties" ON group_members;
CREATE POLICY "Players add their own mates to parties" ON group_members FOR INSERT TO authenticated
  WITH CHECK (public.app_role() = 'player' AND public.owns_mate(family_member_id) AND public.group_open(group_id));

DROP POLICY IF EXISTS "Players take their own mates out of parties" ON group_members;
CREATE POLICY "Players take their own mates out of parties" ON group_members FOR DELETE TO authenticated
  USING (public.app_role() = 'player' AND public.owns_mate(family_member_id));

COMMIT;

-- Check: both rules should be listed
SELECT policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'group_members' AND policyname LIKE 'Players%' ORDER BY policyname;
