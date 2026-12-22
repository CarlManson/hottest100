-- Undo supabase-add-explorer-games.sql: deletes what everyone has heard and every face-off result.
-- My list keeps the order it's in. The site hides Listen through and Face-off once this has run.

BEGIN;

DROP TABLE IF EXISTS explorer_heard;
DROP TABLE IF EXISTS explorer_duels;
DROP FUNCTION IF EXISTS public.limit_explorer_duels();

COMMIT;

NOTIFY pgrst, 'reload schema';
