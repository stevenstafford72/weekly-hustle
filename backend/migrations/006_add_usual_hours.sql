-- Salary jobs get usual hours (e.g. 8:00 AM to 4:00 PM) so one tap adds a shift.
-- Both columns are set or both empty; start and end must differ.
-- Re-runnable: columns use IF NOT EXISTS, constraints are dropped and re-added.
-- Existing rows keep all data; their usual hours stay empty.
-- Apply manually: dev Supabase first, verify, then prod.
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS usual_start TIME;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS usual_end TIME;

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_usual_hours_pair_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_usual_hours_pair_check
    CHECK ((usual_start IS NULL) = (usual_end IS NULL));

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_usual_hours_differ_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_usual_hours_differ_check
    CHECK (usual_start <> usual_end);
