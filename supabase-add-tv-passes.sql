-- TV passes: casting a hidden party shows it on the TV
--
-- Run in the Supabase SQL Editor AFTER supabase-add-hidden-parties.sql. Safe to run more than once.
-- If you run supabase-add-hidden-parties.sql again, run this again after it.
-- Undo with supabase-remove-tv-passes.sql.
--
-- A Chromecast isn't logged in, so it can't see hidden parties. When someone casts one they can see,
-- their phone asks make_tv_pass() for a random pass covering just that party and hands it to the TV,
-- which sends it with each read (x-tv-pass header). A pass:
--   * only covers hidden parties the person making it can see
--   * only lets a logged-out screen read. It can't change anything
--   * stops working after 3 days, or when the login that made it is deleted

BEGIN;

CREATE TABLE IF NOT EXISTS private.tv_passes (
  token TEXT PRIMARY KEY,
  group_ids UUID[] NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE private.tv_passes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tv_passes FROM PUBLIC, anon, authenticated;

-- Hidden parties the pass sent with this request covers. Always empty for someone logged in.
CREATE OR REPLACE FUNCTION private.tv_pass_groups()
RETURNS UUID[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((
    SELECT p.group_ids FROM private.tv_passes p
    WHERE auth.uid() IS NULL
      AND p.token = NULLIF(current_setting('request.headers', true), '')::json ->> 'x-tv-pass'
      AND p.expires_at > now()
  ), '{}'::uuid[])
$$;
REVOKE ALL ON FUNCTION private.tv_pass_groups() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.tv_pass_groups() TO anon, authenticated, service_role;

-- As in supabase-add-hidden-parties.sql, plus the pass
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
      AND NOT (g.id = ANY ((SELECT private.tv_pass_groups())::uuid[]))
  ) END
$$;

-- Makes a pass for the hidden parties in the list that the caller can see. NULL if there are none.
CREATE OR REPLACE FUNCTION public.make_tv_pass(parties UUID[])
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  allowed UUID[];
  pass TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Log in first';
  END IF;
  SELECT array_agg(g.id) INTO allowed FROM groups g
  WHERE g.id = ANY (parties) AND g.hidden
    AND NOT (g.id = ANY ((SELECT private.hidden_groups())::uuid[]));
  IF allowed IS NULL THEN
    RETURN NULL;
  END IF;
  DELETE FROM private.tv_passes WHERE expires_at <= now();
  pass := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO private.tv_passes (token, group_ids, created_by, expires_at)
  VALUES (pass, allowed, auth.uid(), now() + interval '3 days');
  RETURN pass;
END;
$$;
REVOKE ALL ON FUNCTION public.make_tv_pass(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.make_tv_pass(UUID[]) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Check: should say true
SELECT to_regprocedure('public.make_tv_pass(uuid[])') IS NOT NULL
  AND pg_get_functiondef('private.hidden_groups()'::regprocedure) LIKE '%tv_pass_groups%' AS tv_passes_ready;
