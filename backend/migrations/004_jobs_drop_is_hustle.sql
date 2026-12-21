-- Every job is a hustle now; salary is told apart by pay_type = 'salary'.
-- Drops jobs.is_hustle. Former main jobs (is_hustle = false) lose their color
-- so they keep the quiet "Plain" look.
-- Re-runnable: does nothing once the column is gone.
-- Apply manually: dev Supabase first, verify, then prod.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'jobs' AND column_name = 'is_hustle'
    ) THEN
        UPDATE jobs SET color = NULL WHERE is_hustle = false;
        ALTER TABLE jobs DROP COLUMN is_hustle;
    END IF;
END $$;
