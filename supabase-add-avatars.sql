-- Mate avatars: a photo or a cartoon avatar for each mate
--
-- Run AFTER supabase-add-players.sql. Safe to run more than once.
--
-- After this:
--   * family_members.avatar_path: where the mate's picture lives in the `avatars` storage bucket,
--     always "<mate id>/<file>.webp|jpg|png". Empty means the app draws the fallback avatar.
--   * The `avatars` bucket is public to read (Home, TV mode), 200 KB a file at most, images only.
--     The app shrinks every picture to a 256px square (about 10-30 KB) before it uploads.
--   * A player can upload, change and remove pictures only for the mates their login owns.
--   * Admin and Host can upload or remove any mate's picture (so a rude one can come down fast).
--
-- Undo: see the bottom of this file.

BEGIN;

-- 1. The column, which can only point inside that mate's own folder
ALTER TABLE family_members ADD COLUMN IF NOT EXISTS avatar_path TEXT;

ALTER TABLE family_members DROP CONSTRAINT IF EXISTS family_members_avatar_path_check;
ALTER TABLE family_members ADD CONSTRAINT family_members_avatar_path_check CHECK (
  avatar_path IS NULL
  OR avatar_path ~ ('^' || id::text || '/[A-Za-z0-9_-]{1,64}\.(webp|jpg|png)$')
);

-- 2. The bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 204800, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 204800,
  allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/png'];

-- 3. Who may write a file: Admin/Host for any mate, a player only in their own mates' folders.
--    The folder name is checked against the uuid pattern first, so an odd path just says no.
CREATE OR REPLACE FUNCTION public.can_change_avatar(object_name TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  folder TEXT := split_part(object_name, '/', 1);
BEGIN
  IF public.app_role() IN ('admin', 'host') THEN
    RETURN true;
  END IF;
  IF public.app_role() IS DISTINCT FROM 'player'
     OR folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;
  RETURN public.owns_mate(folder::uuid);
END;
$$;
GRANT EXECUTE ON FUNCTION public.can_change_avatar(TEXT) TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can see avatars" ON storage.objects;
CREATE POLICY "Anyone can see avatars" ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Mate owners upload avatars" ON storage.objects;
CREATE POLICY "Mate owners upload avatars" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND public.can_change_avatar(name));

DROP POLICY IF EXISTS "Mate owners replace avatars" ON storage.objects;
CREATE POLICY "Mate owners replace avatars" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND public.can_change_avatar(name))
  WITH CHECK (bucket_id = 'avatars' AND public.can_change_avatar(name));

DROP POLICY IF EXISTS "Mate owners remove avatars" ON storage.objects;
CREATE POLICY "Mate owners remove avatars" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND public.can_change_avatar(name));

COMMIT;

-- Check: the column, the bucket and three write rules
SELECT
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_name = 'family_members' AND column_name = 'avatar_path') AS avatar_column,
  (SELECT public FROM storage.buckets WHERE id = 'avatars') AS bucket_is_public,
  (SELECT COUNT(*) FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'Mate owners%') AS write_rules;

-- Undo (pictures stay in the bucket until you empty it under Storage):
-- BEGIN;
-- DROP POLICY IF EXISTS "Mate owners upload avatars" ON storage.objects;
-- DROP POLICY IF EXISTS "Mate owners replace avatars" ON storage.objects;
-- DROP POLICY IF EXISTS "Mate owners remove avatars" ON storage.objects;
-- ALTER TABLE family_members DROP CONSTRAINT IF EXISTS family_members_avatar_path_check;
-- UPDATE family_members SET avatar_path = NULL;
-- COMMIT;
