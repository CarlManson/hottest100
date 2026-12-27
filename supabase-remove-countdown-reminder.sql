-- Undo supabase-add-countdown-reminder.sql: no reminder an hour before the countdown.
-- Leaves the pg_cron and pg_net extensions on, as other things may use them.

BEGIN;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'remind-before-countdown';
DROP FUNCTION IF EXISTS public.remind_before_countdown();

COMMIT;
