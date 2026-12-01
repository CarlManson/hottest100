-- Hottest 200 locked until the Hottest 100 is complete
--
-- Safe to run more than once.
--
-- After this, no Hottest 200 result (type 'hottest200') can be added or changed until all 100
-- Hottest 100 spots (positions 1-100) have a song, whoever tries (Admin, Host, auto-fill).
-- It also keeps each countdown to its own positions: Hottest 100 = 1-100, Hottest 200 = 101-200.
-- The app hides the Hottest 200 and locks its Countdown tab until then too (src/utils/hottest200Lock.ts).
--
-- Undo: DROP TRIGGER IF EXISTS guard_hottest200_lock ON countdown_results;

BEGIN;

CREATE OR REPLACE FUNCTION public.guard_hottest200_lock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.type = 'hottest100' AND NEW.position NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Hottest 100 positions are 1-100' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.type = 'hottest200' THEN
    IF NEW.position NOT BETWEEN 101 AND 200 THEN
      RAISE EXCEPTION 'Hottest 200 positions are 101-200' USING ERRCODE = 'check_violation';
    END IF;

    IF (
      SELECT count(DISTINCT position)
      FROM countdown_results
      WHERE type = 'hottest100' AND position BETWEEN 1 AND 100
    ) < 100 THEN
      RAISE EXCEPTION 'The Hottest 200 opens once all 100 Hottest 100 songs are in'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_hottest200_lock ON countdown_results;
CREATE TRIGGER guard_hottest200_lock
  BEFORE INSERT OR UPDATE ON countdown_results
  FOR EACH ROW EXECUTE FUNCTION public.guard_hottest200_lock();

COMMIT;
