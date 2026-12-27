-- Undo supabase-add-tv-passes.sql: a hidden party can't be shown on a Chromecast any more.
-- Run this before supabase-remove-hidden-parties.sql if you're undoing both.

BEGIN;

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

DROP FUNCTION IF EXISTS public.make_tv_pass(UUID[]);
DROP FUNCTION IF EXISTS private.tv_pass_groups();
DROP TABLE IF EXISTS private.tv_passes;

COMMIT;

NOTIFY pgrst, 'reload schema';
