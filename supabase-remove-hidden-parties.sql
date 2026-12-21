-- Undo supabase-add-hidden-parties.sql: every party, and everyone in it, is visible to everyone again.
-- Run this before supabase-remove-restricted-links.sql if you're undoing both.
-- archive_private is kept, since it may hold the only full copy of a season with hidden parties.

BEGIN;

DROP POLICY IF EXISTS "Hidden parties stay hidden" ON groups;
DROP POLICY IF EXISTS "Hidden parties stay hidden" ON group_members;
DROP POLICY IF EXISTS "Mates in hidden parties stay hidden" ON family_members;
DROP POLICY IF EXISTS "Mates in hidden parties stay hidden" ON votes;
DROP POLICY IF EXISTS "Mates in hidden parties stay hidden" ON member_profiles;
DROP POLICY IF EXISTS "Mates in hidden parties stay hidden" ON storage.objects;
DROP POLICY IF EXISTS "Players keep hidden parties hidden" ON group_members;

DROP TRIGGER IF EXISTS guard_hidden_groups ON groups;
DROP TRIGGER IF EXISTS note_party_visibility ON groups;
DROP TRIGGER IF EXISTS note_party_visibility ON group_members;
DROP FUNCTION IF EXISTS public.guard_hidden_groups();
DROP FUNCTION IF EXISTS public.note_party_visibility();
DROP FUNCTION IF EXISTS public.mates_hidden_from_public();
DROP FUNCTION IF EXISTS private.hidden_mates();
DROP FUNCTION IF EXISTS private.hidden_groups();
DROP FUNCTION IF EXISTS private.mate_in_hidden_group(UUID);
DROP FUNCTION IF EXISTS private.group_hidden(UUID);
DROP TABLE IF EXISTS party_visibility;

ALTER TABLE groups DROP COLUMN IF EXISTS hidden;

COMMIT;
