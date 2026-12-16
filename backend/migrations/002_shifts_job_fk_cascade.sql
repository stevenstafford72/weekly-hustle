-- Issue #40: shifts.job_id must be ON DELETE CASCADE (schema.sql already says so;
-- prod's foreign key was created without it, so deleting a job with shifts fails there).
-- Re-runnable: does nothing if the foreign key already cascades.
-- Finds the existing foreign key by what it does, not by its name, because the name
-- can differ between databases. Runs as one atomic block.
-- Apply manually: dev Supabase first, verify, then prod (take a backup first).
DO $$
DECLARE
    old_fk text;
BEGIN
    SELECT conname INTO old_fk
    FROM pg_constraint
    WHERE conrelid = 'shifts'::regclass
      AND confrelid = 'jobs'::regclass
      AND contype = 'f'
      AND confdeltype <> 'c';

    IF old_fk IS NOT NULL THEN
        EXECUTE format('ALTER TABLE shifts DROP CONSTRAINT %I', old_fk);
        ALTER TABLE shifts
            ADD CONSTRAINT shifts_job_id_fkey
            FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE;
    END IF;
END $$;
