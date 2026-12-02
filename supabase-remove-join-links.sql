-- Undo supabase-add-join-links.sql: back to the single join code.
-- Puts the oldest link's code back in join_config first so joining stays open.
UPDATE join_config SET code = (SELECT code FROM join_codes ORDER BY created_at LIMIT 1), updated_at = now()
WHERE id = 1 AND EXISTS (SELECT 1 FROM join_codes);
DROP TABLE IF EXISTS join_codes;
