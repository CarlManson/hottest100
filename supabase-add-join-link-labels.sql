-- A name for each join link (e.g. "Netball team"), shown in Settings → Players.
-- Run once in the Supabase SQL Editor after supabase-add-join-links.sql. Safe to run again.
ALTER TABLE join_codes ADD COLUMN IF NOT EXISTS label TEXT CHECK (label IS NULL OR length(label) <= 40);
