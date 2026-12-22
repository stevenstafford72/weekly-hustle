-- Every job and event must have an owner. Run this only AFTER the existing rows
-- have been claimed (see "Claiming existing rows" in migrations/README.md).
-- Refuses, changing nothing, while any row still has no owner. Re-runnable.
-- Apply manually: dev Supabase first, verify, then prod.
DO $$
DECLARE
    unowned bigint;
BEGIN
    SELECT (SELECT count(*) FROM jobs WHERE user_id IS NULL)
         + (SELECT count(*) FROM events WHERE user_id IS NULL)
      INTO unowned;

    IF unowned > 0 THEN
        RAISE EXCEPTION 'Cannot require user_id: % job/event row(s) have no owner. Claim them first (see "Claiming existing rows" in backend/migrations/README.md).', unowned;
    END IF;

    ALTER TABLE jobs ALTER COLUMN user_id SET NOT NULL;
    ALTER TABLE events ALTER COLUMN user_id SET NOT NULL;
END $$;
