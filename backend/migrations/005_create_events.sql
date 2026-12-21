-- Events: blocked time with a start time and a length (no job, no pay).
-- Start time + length instead of an end time, because plans move.
-- Re-runnable: does nothing if the table and index already exist.
-- Apply manually: dev Supabase first, verify, then prod.
CREATE TABLE IF NOT EXISTS events (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL CHECK (length(btrim(title)) > 0),
    event_date DATE NOT NULL,
    start_time TIME NOT NULL,
    planned_minutes INT NOT NULL CHECK (planned_minutes > 0),
    color TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS events_event_date_idx ON events (event_date);
