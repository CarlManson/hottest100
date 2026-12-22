-- Explorer's Listen through and Face-off: remembers what each login has heard and every face-off result
--
-- Run in the Supabase SQL Editor AFTER supabase-add-explorer.sql. Safe to run more than once.
-- Undo with supabase-remove-explorer-games.sql.
--
--   * explorer_heard: the songs a login has listened to, so Listen through picks up where they left off.
--   * explorer_duels: every face-off result, which is what the order is worked out from.
-- Both are private to the login, lock when the countdown starts, and go when the song or the login does (so
-- Archive & Reset clears them with the songs).

BEGIN;

CREATE TABLE IF NOT EXISTS explorer_heard (
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  song_id UUID NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, song_id)
);
CREATE INDEX IF NOT EXISTS explorer_heard_song ON explorer_heard (song_id);

CREATE TABLE IF NOT EXISTS explorer_duels (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  winner_id UUID NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  loser_id UUID NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  -- Too close to call: winner and loser are in no particular order
  draw BOOLEAN NOT NULL DEFAULT false,
  round INT NOT NULL CHECK (round BETWEEN 1 AND 10000),
  -- Part of a "near the line" round
  near BOOLEAN NOT NULL DEFAULT false,
  -- False once a song is moved by hand or the round is undone: remembered, but not used for the order
  counts BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (winner_id <> loser_id)
);
CREATE INDEX IF NOT EXISTS explorer_duels_user ON explorer_duels (user_id);
CREATE INDEX IF NOT EXISTS explorer_duels_winner ON explorer_duels (winner_id);
CREATE INDEX IF NOT EXISTS explorer_duels_loser ON explorer_duels (loser_id);

ALTER TABLE explorer_heard ENABLE ROW LEVEL SECURITY;
ALTER TABLE explorer_duels ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON explorer_heard, explorer_duels FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON explorer_heard, explorer_duels TO authenticated;
GRANT UPDATE (counts) ON explorer_duels TO authenticated;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['explorer_heard', 'explorer_duels'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "People read their own" ON %I', t);
    EXECUTE format('DROP POLICY IF EXISTS "People add their own" ON %I', t);
    EXECUTE format('DROP POLICY IF EXISTS "People change their own" ON %I', t);
    EXECUTE format('DROP POLICY IF EXISTS "People remove their own" ON %I', t);
    EXECUTE format('CREATE POLICY "People read their own" ON %I FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()))', t);
    EXECUTE format('CREATE POLICY "People add their own" ON %I FOR INSERT TO authenticated
      WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.app_role()) IS NOT NULL AND NOT (SELECT public.countdown_started()))', t);
    EXECUTE format('CREATE POLICY "People change their own" ON %I FOR UPDATE TO authenticated
      USING (user_id = (SELECT auth.uid()) AND NOT (SELECT public.countdown_started())) WITH CHECK (user_id = (SELECT auth.uid()))', t);
    EXECUTE format('CREATE POLICY "People remove their own" ON %I FOR DELETE TO authenticated
      USING (user_id = (SELECT auth.uid()) AND NOT (SELECT public.countdown_started()))', t);
  END LOOP;
END $$;

-- Far more than anyone needs, so one login can't fill the database
CREATE OR REPLACE FUNCTION public.limit_explorer_duels()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT COUNT(*) FROM explorer_duels WHERE user_id = NEW.user_id) >= 10000 THEN
    RAISE EXCEPTION 'That''s a lot of face-offs. Start Face-off over to keep going.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.limit_explorer_duels() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS limit_explorer_duels ON explorer_duels;
CREATE TRIGGER limit_explorer_duels BEFORE INSERT ON explorer_duels
  FOR EACH ROW EXECUTE FUNCTION public.limit_explorer_duels();

COMMIT;

-- Tell the API about the new tables straight away
NOTIFY pgrst, 'reload schema';

-- Check: should say 2, 8
SELECT (SELECT COUNT(*) FROM pg_class WHERE relname IN ('explorer_heard', 'explorer_duels') AND relrowsecurity) AS private_tables,
       (SELECT COUNT(*) FROM pg_policies WHERE tablename IN ('explorer_heard', 'explorer_duels')) AS rules;
