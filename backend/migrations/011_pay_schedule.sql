-- How often a job pays and when the next check lands, so the app can list every
-- payday (every 2 weeks from Dec 31, the 1st and 15th, ...) and estimate each check.
-- pay_frequency: weekly | biweekly | semimonthly | monthly. next_payday is any
-- real payday; the others are worked out from it. Both are set, or neither.
-- Re-runnable: columns use IF NOT EXISTS, constraints are dropped and re-added.
-- Existing rows keep all data; no job has a pay schedule until the user sets one.
-- Apply manually: dev Supabase first, verify, then prod. Apply BEFORE deploying the backend.
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS pay_frequency TEXT;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS next_payday DATE;

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_pay_frequency_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_pay_frequency_check
    CHECK (pay_frequency IN ('weekly', 'biweekly', 'semimonthly', 'monthly'));

ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_payday_pair_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_payday_pair_check
    CHECK ((pay_frequency IS NULL) = (next_payday IS NULL));
