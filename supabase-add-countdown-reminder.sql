-- Remind phones about an hour before the countdown starts
--
-- Run in the Supabase SQL Editor AFTER supabase-add-push.sql. Safe to run more than once.
-- Undo with supabase-remove-countdown-reminder.sql.
--
-- Every 5 minutes the database looks at the countdown date (Settings > Event). Between 60 and 20 minutes
-- before it, with no songs in yet, it asks the send-push function to send the reminder. The function
-- checks the time again and sends it once per countdown date, to phones with song alerts turned on.
-- The rest of the year this does nothing.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION public.remind_before_countdown()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  starts_at TIMESTAMPTZ;
BEGIN
  SELECT (value #>> '{}')::timestamptz INTO starts_at FROM app_settings WHERE key = 'countdown_date';
  IF starts_at IS NULL OR now() < starts_at - interval '60 minutes' OR now() > starts_at - interval '20 minutes' THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM countdown_results) THEN RETURN; END IF;

  PERFORM net.http_post(
    url := 'https://zdreyukksqvhwxyvdvnt.supabase.co/functions/v1/send-push',
    body := '{"action":"reminder"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 20000
  );
END;
$$;
REVOKE ALL ON FUNCTION public.remind_before_countdown() FROM PUBLIC, anon, authenticated;

-- Same name = replaces the old schedule, so running this twice doesn't double it up
SELECT cron.schedule('remind-before-countdown', '*/5 * * * *', 'SELECT public.remind_before_countdown()');

COMMIT;

-- Check: one active job
SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'remind-before-countdown';
