# Database migrations

There is no migration tool. Schema changes are SQL files applied **by hand** in the Supabase SQL editor, so this folder and the log below are the record of what each database has. `schema.sql` always describes the end state.

## Convention

- File name: `NNN_short_description.sql` (`001_`, `002_`, ... in order, no gaps).
- Never edit a migration after it has been applied anywhere. Write a new one.
- Write it to be re-runnable where possible (`ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`).
- Update `schema.sql` in the same commit, so a fresh database built from it equals an upgraded one. A test enforces this.
- Add a row to the log below in the same commit (a test enforces this too).

## Workflow for a schema change

1. Write the migration, update `schema.sql`, add the log row with `pending` dates, run the tests.
2. Apply it to **dev** (Supabase SQL editor, `weekly-hustle-dev`), then run the drift check against dev.
3. Get approval, then apply it to **prod** and run the drift check against prod.
4. Fill in the dates in the log.

## Drift check

`schema_check.py` (run from `backend/`) builds `schema.sql` into a scratch schema of the Docker test DB (start it first: `docker compose -f docker-compose.test.yml up -d --wait`) and compares tables, columns, constraints and indexes with a real database. Everything it does to the target is read-only. Exit code 0 = matches, 1 = drift.

- **Dev** (the `DATABASE_URL` in your `.env`): `python schema_check.py --target-env DATABASE_URL`
- **Prod** (its URL only lives on the backend host, so use the SQL editor):
  1. `python schema_check.py --print-sql` and paste the output into the Supabase SQL editor for the **prod** project (read-only `SELECT`).
  2. Copy the result's JSON into `backend/snapshots/prod.json` (this folder is git-ignored).
  3. `python schema_check.py --snapshot-file snapshots/prod.json`

Run it after every migration and before a release.

**Automatic dev check (GitHub Actions, `.github/workflows/schema-drift.yml`):** runs the dev check on pushes that touch `schema.sql` or `migrations/`, every night, and on demand (Actions tab, "Run workflow"). It needs the repo secret `DEV_DATABASE_URL` (the dev connection string, Supabase *pooler* address). Expect it to go red when you push a new migration before applying it to dev: that is the reminder to apply it. Prod is not checked automatically (#118).

## Log

| # | File | What it does | Dev applied | Prod applied | Issue |
|---|------|--------------|-------------|--------------|-------|
| 001 | `001_add_job_details.sql` | Adds `color`, `job_type`, `gets_tips`, `notes` to `jobs` | before 2026-12-16 (date not recorded) | before 2026-12-16 (date not recorded) | #19 |
| 002 | `002_shifts_job_fk_cascade.sql` | Recreates the `shifts.job_id` foreign key with `ON DELETE CASCADE` if it lacks it | 2026-12-16 (already matched; drift check clean, no change needed) | 2026-12-16 (drift check clean) | #40 |
| 003 | `003_jobs_hourly_rate_constraints.sql` | `jobs.hourly_rate` becomes `NUMERIC(10,2)` and gets `CHECK (hourly_rate >= 0)` | 2026-12-16 (already matched; drift check clean, no change needed) | 2026-12-16 (drift check clean) | #47 |
| 004 | `004_jobs_drop_is_hustle.sql` | Drops `jobs.is_hustle` (salary is `pay_type = 'salary'`); former main jobs get `color = NULL` (Plain) | 2026-12-21 (drift check clean) | 2026-12-22 | #57 |
| 005 | `005_create_events.sql` | Creates the `events` table (blocked time: title, date, start time, length, color, notes) and an index on `event_date` | 2026-12-21 (drift check clean) | 2026-12-22 | #76 |
| 006 | `006_add_usual_hours.sql` | Adds `jobs.usual_start` and `jobs.usual_end` (a salary job's usual hours) with checks: both set or both empty, and different | 2026-12-21 (drift check clean) | 2026-12-22 | #85 |
| 007 | `007_add_user_id.sql` | Adds nullable `user_id` (to `auth.users`, cascade) on `jobs` and `events`, two indexes, and row level security (no policies) on `jobs`, `shifts`, `events` | 2026-12-21 (drift check clean; RLS to confirm in the table editor) | 2026-12-22 | #88 |
| 008 | `008_require_user_id.sql` | Makes `jobs.user_id` and `events.user_id` NOT NULL; refuses while any row has no owner | 2026-12-22 | 2026-12-22 | #92 |
| 009 | `009_jobs_salary_amount_and_job_type_detail.sql` | Adds `jobs.salary_amount` (yearly pay of a salary job, moved out of `hourly_rate` for existing salary rows) and `jobs.job_type_detail` (what "Other" work is) | pending | pending | #102 |
| 010 | `010_weekly_schedule.sql` | Adds `jobs.work_days` (days of the week a job is worked), `jobs.schedule_filled_until` and `shifts.auto_generated`, with checks (valid days; a schedule needs usual hours) | pending | pending | #103 |
| 011 | `011_pay_schedule.sql` | Adds `jobs.pay_frequency` (weekly, biweekly, semimonthly, monthly) and `jobs.next_payday`, set together or not at all | pending | pending | #105 |
| 012 | `012_pay_how_and_paydays.sql` | Renames `jobs.next_payday` to `last_payday`, adds `per_shift` to `pay_frequency`, `jobs.check_take_home` / `check_gross`, `jobs.tips_paid`, and the `paydays` table (what the user entered for a payday) | pending | pending | #108 |

## Claiming existing rows (before 008)

Rows created before sign-in existed have no owner (`user_id` is NULL). After you have signed in once on an environment, give them to your account, then apply 008:

1. Supabase > Authentication > Users: copy your user id (a UUID).
2. In that environment's SQL editor (replace the id, keep the quotes):

```sql
UPDATE jobs   SET user_id = 'YOUR-USER-ID' WHERE user_id IS NULL;
UPDATE events SET user_id = 'YOUR-USER-ID' WHERE user_id IS NULL;
SELECT (SELECT count(*) FROM jobs WHERE user_id IS NULL) AS unowned_jobs,
       (SELECT count(*) FROM events WHERE user_id IS NULL) AS unowned_events;  -- both 0
```

3. Apply `008_require_user_id.sql`, then run the drift check.

Shifts need nothing: they belong to their job.
