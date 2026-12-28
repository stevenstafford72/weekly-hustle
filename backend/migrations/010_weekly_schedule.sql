-- A job's weekly schedule: which days of the week the user works it (the hours
-- are the existing usual_start / usual_end). The app creates real shifts from it,
-- six weeks ahead, and remembers how far it has filled (schedule_filled_until) so a
-- shift the user deletes stays deleted. shifts.auto_generated marks the shifts the
-- schedule created; editing one makes it the user's own again.
-- Days: Monday = 0 ... Sunday = 6. A schedule needs usual hours.
-- Re-runnable: columns use IF NOT EXISTS, constraints are dropped and re-added.
-- Existing rows keep all data; no job has a schedule until the user sets one.
-- Apply manually: dev Supabase first, verify, then prod.
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS work_days SMALLINT[] NOT NULL DEFAULT '{}';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS schedule_filled_until DATE;

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_work_days_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_work_days_check
    CHECK (work_days <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::smallint[]);

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_work_days_need_hours_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_work_days_need_hours_check
    CHECK (cardinality(work_days) = 0 OR usual_start IS NOT NULL);

ALTER TABLE shifts ADD COLUMN IF NOT EXISTS auto_generated BOOLEAN NOT NULL DEFAULT FALSE;
