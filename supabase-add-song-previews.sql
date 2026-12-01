-- Preview clips for songs (triple j's ~30 second samples from the voting site).
-- Already applied to the live database on 1 Dec 2026. Safe to run again.
alter table songs add column if not exists preview_url text;
