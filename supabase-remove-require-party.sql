-- Undo supabase-require-party.sql: mates can be in no party again. Changes no data.
BEGIN;
DROP TRIGGER IF EXISTS require_party_for_new_mate ON family_members;
DROP TRIGGER IF EXISTS keep_mates_in_a_party_delete ON group_members;
DROP TRIGGER IF EXISTS keep_mates_in_a_party_update ON group_members;
DROP FUNCTION IF EXISTS public.require_party_for_new_mate();
DROP FUNCTION IF EXISTS public.keep_mates_in_a_party();
DROP FUNCTION IF EXISTS public.add_mate(TEXT, UUID, BOOLEAN);
COMMIT;
