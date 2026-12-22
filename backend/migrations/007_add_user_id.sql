-- Owners: every job and event belongs to a signed-in Supabase user.
-- Shifts get no column of their own; they belong to their job.
-- user_id is nullable on purpose: existing rows have no owner until they are
-- claimed (migration 008 makes it NOT NULL). The old backend keeps working.
-- Also turns on row level security (no policies) for the three tables, so the
-- Supabase Data API (publishable key in the browser) can read none of them.
-- The backend connects as the table owner and is not affected.
-- Re-runnable. Apply manually: dev Supabase first, verify, then prod.
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE events ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS jobs_user_id_idx ON jobs (user_id);
CREATE INDEX IF NOT EXISTS events_user_id_event_date_idx ON events (user_id, event_date);

ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
