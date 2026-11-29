-- Song alerts when the app is closed (web push).
-- Run once in the Supabase SQL Editor, then deploy the send-push function
-- (see supabase/functions/send-push/index.ts). Safe to run again.

-- One row per phone that turned alerts on. member_id is the mate they said they are (for pick alerts).
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  member_id UUID REFERENCES family_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Alerts already sent, by key, so each goes out once
CREATE TABLE IF NOT EXISTS push_log (
  key TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- No policies: nobody reads these through the API. Phones add and remove themselves through the
-- two functions below, and the send-push function uses the service role.
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_log ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION save_push_subscription(p_endpoint TEXT, p_p256dh TEXT, p_auth TEXT, p_member_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO push_subscriptions (endpoint, p256dh, auth, member_id)
  VALUES (
    p_endpoint, p_p256dh, p_auth,
    (SELECT id FROM family_members WHERE id = p_member_id)
  )
  ON CONFLICT (endpoint) DO UPDATE
    SET p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        member_id = EXCLUDED.member_id,
        updated_at = NOW();
$$;

CREATE OR REPLACE FUNCTION remove_push_subscription(p_endpoint TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM push_subscriptions WHERE endpoint = p_endpoint;
$$;

REVOKE ALL ON FUNCTION save_push_subscription(TEXT, TEXT, TEXT, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION remove_push_subscription(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION save_push_subscription(TEXT, TEXT, TEXT, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION remove_push_subscription(TEXT) TO anon, authenticated;

-- The VAPID key pair used to sign push alerts. send-push makes it on first use and is the only reader
-- (service role); Supabase secrets VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY take priority if set.
CREATE TABLE IF NOT EXISTS push_config (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  vapid_public_key TEXT NOT NULL,
  vapid_private_key TEXT NOT NULL,
  vapid_subject TEXT NOT NULL DEFAULT 'mailto:admin@fairest100.au'
);
ALTER TABLE push_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON push_config FROM anon, authenticated;
