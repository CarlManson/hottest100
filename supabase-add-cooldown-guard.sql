-- AI nickname/profile cooldowns: only the Admin can clear them
--
-- Run AFTER supabase-add-roles.sql (needs app_role()). Safe to run more than once.
--
-- After this, for everyone except the Admin (Host and player logins):
--   * last_label_regeneration and last_music_taste_update can only be set to "now", never wound back
--     or cleared, so a cooldown can't be skipped from the browser.
--   * A new nickname or profile can't be saved while that mate's 24-hour cooldown is running.
-- The Admin can still clear every cooldown (Settings → AI Prompts → Reset rate limit).
-- The generate-profile function checks the same cooldowns before it spends any API credit.
--
-- Undo: DROP TRIGGER IF EXISTS guard_profile_cooldowns ON member_profiles;

BEGIN;

CREATE OR REPLACE FUNCTION public.guard_profile_cooldowns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cooldown CONSTANT interval := interval '24 hours';
  slack CONSTANT interval := interval '10 minutes';
BEGIN
  -- The Admin, and server-side work with no signed-in user (SQL editor, service role), are not limited
  IF auth.uid() IS NULL OR coalesce(public.app_role() = 'admin', false) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF (NEW.last_label_regeneration IS NOT NULL AND NEW.last_label_regeneration < now() - slack)
       OR (NEW.last_music_taste_update IS NOT NULL AND NEW.last_music_taste_update < now() - slack) THEN
      RAISE EXCEPTION 'Only the Admin can clear AI cooldowns' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Nickname
  IF NEW.last_label_regeneration IS DISTINCT FROM OLD.last_label_regeneration THEN
    IF NEW.last_label_regeneration IS NULL OR NEW.last_label_regeneration < now() - slack THEN
      RAISE EXCEPTION 'Only the Admin can clear AI cooldowns' USING ERRCODE = '42501';
    END IF;
    IF OLD.last_label_regeneration IS NOT NULL AND OLD.last_label_regeneration > now() - cooldown THEN
      RAISE EXCEPTION 'This nickname was made in the last 24 hours' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.label IS DISTINCT FROM OLD.label
        AND OLD.last_label_regeneration IS NOT NULL AND OLD.last_label_regeneration > now() - cooldown THEN
    RAISE EXCEPTION 'This nickname was made in the last 24 hours' USING ERRCODE = '42501';
  END IF;

  -- Music taste profile
  IF NEW.last_music_taste_update IS DISTINCT FROM OLD.last_music_taste_update THEN
    IF NEW.last_music_taste_update IS NULL OR NEW.last_music_taste_update < now() - slack THEN
      RAISE EXCEPTION 'Only the Admin can clear AI cooldowns' USING ERRCODE = '42501';
    END IF;
    IF OLD.last_music_taste_update IS NOT NULL AND OLD.last_music_taste_update > now() - cooldown THEN
      RAISE EXCEPTION 'This profile was made in the last 24 hours' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.music_taste_description IS DISTINCT FROM OLD.music_taste_description
        AND OLD.last_music_taste_update IS NOT NULL AND OLD.last_music_taste_update > now() - cooldown THEN
    RAISE EXCEPTION 'This profile was made in the last 24 hours' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_profile_cooldowns ON member_profiles;
CREATE TRIGGER guard_profile_cooldowns
  BEFORE INSERT OR UPDATE ON member_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_cooldowns();

COMMIT;
