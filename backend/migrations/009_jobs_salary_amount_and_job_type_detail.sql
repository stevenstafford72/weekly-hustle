-- A salary job's yearly amount gets its own column instead of borrowing
-- hourly_rate (which was a rate per hour for the other pay types).
-- Also adds job_type_detail: what "Other" type of work is, in the user's words.
-- Re-runnable: the column adds use IF NOT EXISTS, the constraint is dropped and
-- re-added, and the data move only touches salary rows that still have the old value.
-- Existing salary rows keep their amount: it moves from hourly_rate to salary_amount.
-- Apply manually: dev Supabase first, verify, then prod. Apply this BEFORE deploying
-- the backend that reads salary_amount.
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_amount NUMERIC(12,2);
ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_salary_amount_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_salary_amount_check CHECK (salary_amount >= 0);

ALTER TABLE jobs ADD COLUMN IF NOT EXISTS job_type_detail TEXT;

UPDATE jobs
SET salary_amount = hourly_rate,
    hourly_rate = NULL
WHERE pay_type = 'salary' AND salary_amount IS NULL AND hourly_rate IS NOT NULL;
