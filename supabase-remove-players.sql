-- Undo supabase-add-players.sql: players can no longer change anything.
-- Admin and Host are untouched. Player logins stay in Authentication → Users (delete them there
-- if you want them gone); their mates stay too. The owner columns are kept so nothing is lost.

BEGIN;

DROP POLICY IF EXISTS "Players add their own mates" ON family_members;
DROP POLICY IF EXISTS "Players change their own mates" ON family_members;
DROP POLICY IF EXISTS "Players delete their own mates" ON family_members;
DROP POLICY IF EXISTS "Players pick for their own mates" ON votes;
DROP POLICY IF EXISTS "Players change their own mates' profiles" ON member_profiles;
DROP POLICY IF EXISTS "Players make parties" ON groups;
DROP POLICY IF EXISTS "Players change their own parties" ON groups;
DROP POLICY IF EXISTS "Players delete their own parties" ON groups;
DROP POLICY IF EXISTS "Players fill their own parties" ON group_members;
DROP POLICY IF EXISTS "Players add their own mates to parties" ON group_members;
DROP POLICY IF EXISTS "Players take their own mates out of parties" ON group_members;

-- Stop the Join screen making new logins
UPDATE join_config SET code = NULL, updated_at = NOW() WHERE id = 1;

COMMIT;
