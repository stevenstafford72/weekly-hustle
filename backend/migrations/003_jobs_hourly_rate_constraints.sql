-- Drift found by schema_check.py on prod: jobs.hourly_rate is plain NUMERIC with no
-- CHECK, but schema.sql has DECIMAL(10,2) CHECK (hourly_rate >= 0).
-- BEFORE running, check the data fits (read-only):
--   SELECT count(*) FROM jobs WHERE hourly_rate < 0;                        -- must be 0
--   SELECT max(abs(hourly_rate)), bool_or(hourly_rate <> round(hourly_rate, 2)) FROM jobs;
--     -- max must be below 100000000, and the second value false, or values get rounded
-- Re-runnable: same type is a no-op, and the CHECK is only added if missing.
-- Apply manually: dev Supabase first, verify, then prod (take a backup first).
ALTER TABLE jobs ALTER COLUMN hourly_rate TYPE NUMERIC(10,2);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'jobs'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%hourly_rate >=%'
    ) THEN
        ALTER TABLE jobs ADD CONSTRAINT jobs_hourly_rate_check CHECK (hourly_rate >= 0);
    END IF;
END $$;
