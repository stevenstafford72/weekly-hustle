-- How a job pays, in the user's terms: how often (now also "paid out each shift"),
-- the LAST payday (the app counts every other payday forwards and backwards from
-- it), and what the user took home that day, so checks can be estimated after taxes.
--   jobs.next_payday  -> jobs.last_payday   (any date already saved still works as the anchor)
--   jobs.check_take_home / check_gross      the last check, after / before deductions
--   jobs.tips_paid                          none | cash (paid out each shift) | check (on the paycheck)
--   paydays                                 what the user entered for a payday (raises, bonuses)
-- Re-runnable: the rename is skipped once done, constraints are dropped and re-added,
-- tables and columns use IF NOT EXISTS. Existing rows keep all data.
-- Apply manually: dev Supabase first, verify, then prod. Apply BEFORE deploying the backend.
DO $$
DECLARE
    has_next BOOLEAN := EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'jobs' AND column_name = 'next_payday');
    has_last BOOLEAN := EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'jobs' AND column_name = 'last_payday');
BEGIN
    IF has_next AND NOT has_last THEN
        ALTER TABLE jobs RENAME COLUMN next_payday TO last_payday;
    ELSIF has_next AND has_last THEN
        -- 011 was run again after this migration: its column is a leftover
        ALTER TABLE jobs DROP COLUMN next_payday;
    END IF;
END $$;

ALTER TABLE jobs ADD COLUMN IF NOT EXISTS check_take_home NUMERIC(12,2);
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS check_gross NUMERIC(12,2);
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS tips_paid TEXT NOT NULL DEFAULT 'none';

-- jobs that were marked "gets tips" were paid their tips as they went
UPDATE jobs SET tips_paid = 'cash' WHERE gets_tips AND tips_paid = 'none';

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_pay_frequency_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_pay_frequency_check
    CHECK (pay_frequency IN ('per_shift', 'weekly', 'biweekly', 'semimonthly', 'monthly'));

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_payday_pair_check;
ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_last_payday_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_last_payday_check CHECK (
    (pay_frequency IS NULL AND last_payday IS NULL)
    OR (pay_frequency = 'per_shift' AND last_payday IS NULL)
    OR (pay_frequency IN ('weekly', 'biweekly', 'semimonthly', 'monthly') AND last_payday IS NOT NULL)
);

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_check_amounts_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_check_amounts_check
    CHECK (check_take_home >= 0 AND check_gross >= 0);

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_check_needs_payday_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_check_needs_payday_check
    CHECK ((check_take_home IS NULL AND check_gross IS NULL) OR last_payday IS NOT NULL);

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_tips_paid_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_tips_paid_check CHECK (tips_paid IN ('none', 'cash', 'check'));

CREATE TABLE IF NOT EXISTS paydays (
    id SERIAL PRIMARY KEY,
    job_id INT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    pay_date DATE NOT NULL,
    take_home NUMERIC(12,2) NOT NULL CHECK (take_home >= 0),
    gross NUMERIC(12,2) CHECK (gross >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT paydays_job_date_key UNIQUE (job_id, pay_date)
);
ALTER TABLE paydays ENABLE ROW LEVEL SECURITY;
