-- Several join links, each with an optional party that new players start in.
-- Run once in the Supabase SQL Editor. Safe to run again.
-- Until it's run, Settings → Players keeps the single join code (join_config).

CREATE TABLE IF NOT EXISTS join_codes (
  code TEXT PRIMARY KEY CHECK (code = lower(btrim(code)) AND length(code) >= 4),
  -- The party new players go into. Cleared if the party is deleted (or at Archive & Reset)
  group_id UUID REFERENCES groups(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Server only: the players edge function uses the service role. No policies, so the
-- public API can't read the codes.
ALTER TABLE join_codes ENABLE ROW LEVEL SECURITY;

-- Bring the existing code across, so links already shared keep working
INSERT INTO join_codes (code)
SELECT lower(btrim(code)) FROM join_config
WHERE id = 1 AND code IS NOT NULL AND length(btrim(code)) >= 4
ON CONFLICT (code) DO NOTHING;
