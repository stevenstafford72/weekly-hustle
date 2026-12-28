"""The migration files must upgrade an old jobs table without losing data."""

from decimal import Decimal
from pathlib import Path

import psycopg
import pytest

MIGRATION = Path(__file__).resolve().parents[2] / "migrations" / "001_add_job_details.sql"

OLD_JOBS_TABLE = """
CREATE TABLE jobs (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    is_hustle BOOLEAN NOT NULL DEFAULT TRUE,
    pay_type TEXT NOT NULL CHECK (pay_type IN ('salary', 'hourly', 'per_gig')),
    hourly_rate DECIMAL(10,2) CHECK (hourly_rate >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)
"""


def test_migration_001_keeps_existing_jobs_and_sets_defaults(scratch_schema):
    # Arrange: an old-shape jobs table with one row
    conn = scratch_schema.conn
    conn.execute(OLD_JOBS_TABLE)
    conn.execute("INSERT INTO jobs (name, pay_type, hourly_rate) VALUES ('Old', 'hourly', 12)")

    # Act: run it twice to prove it is idempotent
    conn.execute(MIGRATION.read_text())
    conn.execute(MIGRATION.read_text())

    # Assert
    rows = conn.execute("SELECT name, color, job_type, gets_tips, notes FROM jobs").fetchall()
    assert rows == [{"name": "Old", "color": None, "job_type": "other", "gets_tips": False, "notes": ""}]


# --- 002 / 003: bring a drifted (prod-shaped) database back to schema.sql -------

import schema_check  # noqa: E402

BACKEND = Path(__file__).resolve().parents[2]
SCHEMA_SQL = BACKEND / "schema.sql"
MIGRATION_002 = BACKEND / "migrations" / "002_shifts_job_fk_cascade.sql"
MIGRATION_003 = BACKEND / "migrations" / "003_jobs_hourly_rate_constraints.sql"


def make_drifted_db(conn, name):
    """Build schema.sql, then break it the way prod is broken. Returns the schema.sql snapshot."""
    load_schema(conn)
    expected = schema_check.snapshot(conn, name)
    # prod: FK with a different name and no CASCADE; plain numeric; no CHECK
    conn.execute("ALTER TABLE shifts DROP CONSTRAINT shifts_job_id_fkey")
    conn.execute("ALTER TABLE shifts ADD CONSTRAINT shifts_job_id_other_fkey FOREIGN KEY (job_id) REFERENCES jobs(id)")
    conn.execute("ALTER TABLE jobs ALTER COLUMN hourly_rate TYPE NUMERIC")
    conn.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_hourly_rate_check")
    return expected


def test_the_drifted_database_really_differs_before_the_migrations(scratch_schema):
    # Arrange / Act
    expected = make_drifted_db(scratch_schema.conn, scratch_schema.name)

    # Assert: guards the next tests against passing because the setup did nothing
    assert len(schema_check.diff(expected, schema_check.snapshot(scratch_schema.conn, scratch_schema.name))) == 4


def test_migrations_002_and_003_remove_all_drift_and_are_rerunnable(scratch_schema):
    # Arrange
    conn = scratch_schema.conn
    expected = make_drifted_db(conn, scratch_schema.name)

    # Act: run both twice
    for _ in range(2):
        conn.execute(MIGRATION_002.read_text())
        conn.execute(MIGRATION_003.read_text())

    # Assert
    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []


def test_migrations_002_and_003_keep_existing_rows(scratch_schema):
    # Arrange
    conn = scratch_schema.conn
    make_drifted_db(conn, scratch_schema.name)
    job_id = conn.execute(
        "INSERT INTO jobs (name, pay_type, hourly_rate) VALUES ('Valet', 'hourly', 18.50) RETURNING id"
    ).fetchone()["id"]
    conn.execute("INSERT INTO shifts (job_id, shift_date, planned_minutes) VALUES (%s, '2026-12-14', 60)", (job_id,))

    # Act
    conn.execute(MIGRATION_002.read_text())
    conn.execute(MIGRATION_003.read_text())

    # Assert
    assert conn.execute("SELECT count(*) AS n FROM jobs").fetchone()["n"] == 1
    assert conn.execute("SELECT count(*) AS n FROM shifts").fetchone()["n"] == 1
    assert str(conn.execute("SELECT hourly_rate FROM jobs").fetchone()["hourly_rate"]) == "18.50"


def test_after_migration_002_deleting_a_job_deletes_its_shifts(scratch_schema):
    # Arrange: the #40 failure scenario
    conn = scratch_schema.conn
    make_drifted_db(conn, scratch_schema.name)
    job_id = conn.execute("INSERT INTO jobs (name, pay_type) VALUES ('Valet', 'hourly') RETURNING id").fetchone()["id"]
    conn.execute("INSERT INTO shifts (job_id, shift_date, planned_minutes) VALUES (%s, '2026-12-14', 60)", (job_id,))
    conn.execute(MIGRATION_002.read_text())

    # Act
    conn.execute("DELETE FROM jobs WHERE id = %s", (job_id,))

    # Assert
    assert conn.execute("SELECT count(*) AS n FROM shifts").fetchone()["n"] == 0


def test_migration_003_rejects_a_negative_rate_afterwards(scratch_schema):
    # Arrange
    import psycopg

    conn = scratch_schema.conn
    make_drifted_db(conn, scratch_schema.name)
    conn.execute(MIGRATION_003.read_text())

    # Act / Assert
    try:
        conn.execute("INSERT INTO jobs (name, pay_type, hourly_rate) VALUES ('Bad', 'hourly', -1)")
    except psycopg.errors.CheckViolation:
        return
    raise AssertionError("a negative hourly_rate was accepted")


def load_schema(conn):
    """schema.sql, with user_id made nullable again, as it is before migration 008.

    The tests of migrations 001-007 insert rows without an owner; only the 008
    tests (and the drift tests) use schema.sql exactly as written.
    """
    conn.execute(SCHEMA_SQL.read_text())
    conn.execute("ALTER TABLE jobs ALTER COLUMN user_id DROP NOT NULL")
    conn.execute("ALTER TABLE events ALTER COLUMN user_id DROP NOT NULL")


# --- 004: drop jobs.is_hustle ---------------------------------------------------

MIGRATION_004 = BACKEND / "migrations" / "004_jobs_drop_is_hustle.sql"


def make_pre_004_db(conn):
    """schema.sql with the is_hustle column put back, as dev and prod have it today."""
    load_schema(conn)
    conn.execute("ALTER TABLE jobs ADD COLUMN is_hustle BOOLEAN NOT NULL DEFAULT TRUE")


def test_migration_004_drops_the_column_and_is_rerunnable(scratch_schema):
    # Arrange
    conn = scratch_schema.conn
    make_pre_004_db(conn)
    conn.execute("ALTER TABLE jobs DROP COLUMN is_hustle")
    expected = schema_check.snapshot(conn, scratch_schema.name)  # = schema.sql
    conn.execute("ALTER TABLE jobs ADD COLUMN is_hustle BOOLEAN NOT NULL DEFAULT TRUE")

    # Act: run it twice
    conn.execute(MIGRATION_004.read_text())
    conn.execute(MIGRATION_004.read_text())

    # Assert: the table matches schema.sql again
    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []


def test_migration_004_makes_former_main_jobs_plain_and_keeps_every_row(scratch_schema):
    # Arrange: a main job and a side hustle, both with a color
    conn = scratch_schema.conn
    make_pre_004_db(conn)
    conn.execute(
        "INSERT INTO jobs (name, pay_type, is_hustle, color) VALUES "
        "('Momentum', 'salary', false, '#4b4fd9'), ('Uber', 'per_gig', true, '#0e7c86')"
    )

    # Act
    conn.execute(MIGRATION_004.read_text())

    # Assert
    rows = conn.execute("SELECT name, color FROM jobs ORDER BY id").fetchall()
    assert rows == [{"name": "Momentum", "color": None}, {"name": "Uber", "color": "#0e7c86"}]


# --- 005: events table ----------------------------------------------------------

MIGRATION_005 = BACKEND / "migrations" / "005_create_events.sql"


def test_migration_005_builds_the_table_schema_sql_describes_and_is_rerunnable(scratch_schema):
    # Arrange: the expected shape, from schema.sql
    conn = scratch_schema.conn
    load_schema(conn)
    expected = schema_check.snapshot(conn, scratch_schema.name)
    conn.execute("DROP TABLE events")

    # Act: run it twice
    conn.execute(MIGRATION_005.read_text())
    conn.execute(MIGRATION_005.read_text())
    # schema.sql is the end state, so 007 (owners on events) completes the table
    conn.execute((BACKEND / "migrations" / "007_add_user_id.sql").read_text())

    # Assert
    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []


def test_migration_005_keeps_existing_jobs_and_shifts(scratch_schema):
    # Arrange: the database as it is before 005
    conn = scratch_schema.conn
    load_schema(conn)
    conn.execute("DROP TABLE events")
    job_id = conn.execute("INSERT INTO jobs (name, pay_type) VALUES ('Valet', 'hourly') RETURNING id").fetchone()["id"]
    conn.execute("INSERT INTO shifts (job_id, shift_date, planned_minutes) VALUES (%s, '2026-12-14', 60)", (job_id,))

    # Act
    conn.execute(MIGRATION_005.read_text())

    # Assert
    assert conn.execute("SELECT count(*) AS n FROM jobs").fetchone()["n"] == 1
    assert conn.execute("SELECT count(*) AS n FROM shifts").fetchone()["n"] == 1


@pytest.mark.parametrize(
    "values",
    ["('   ', '2026-12-15', '18:00', 60)", "('Study', '2026-12-15', '18:00', 0)", "('Study', '2026-12-15', NULL, 60)"],
    ids=["blank title", "zero minutes", "no start time"],
)
def test_events_table_rejects_invalid_rows(scratch_schema, values):
    # Arrange
    conn = scratch_schema.conn
    load_schema(conn)

    # Act / Assert
    with pytest.raises(psycopg.errors.IntegrityError):
        conn.execute(f"INSERT INTO events (title, event_date, start_time, planned_minutes) VALUES {values}")


# --- 006: usual hours -----------------------------------------------------------

MIGRATION_006 = BACKEND / "migrations" / "006_add_usual_hours.sql"


def make_pre_006_db(conn):
    """schema.sql without the usual-hours columns, as dev and prod have it before 006."""
    load_schema(conn)
    expected = schema_check.snapshot(conn, conn.execute("SELECT current_schema() AS s").fetchone()["s"])
    conn.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_usual_hours_pair_check")
    conn.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_usual_hours_differ_check")
    # a later migration (010) put a check on usual_start; it can't exist before 006
    conn.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_work_days_need_hours_check")
    conn.execute("ALTER TABLE jobs DROP COLUMN usual_start")
    conn.execute("ALTER TABLE jobs DROP COLUMN usual_end")
    return expected


def test_migration_006_matches_schema_sql_and_is_rerunnable(scratch_schema):
    conn = scratch_schema.conn
    expected = make_pre_006_db(conn)

    for _ in range(2):
        conn.execute(MIGRATION_006.read_text())
    # migration 010 comes after 006: it adds the check that needs the usual hours
    conn.execute(
        "ALTER TABLE jobs ADD CONSTRAINT jobs_work_days_need_hours_check "
        "CHECK (cardinality(work_days) = 0 OR usual_start IS NOT NULL)"
    )

    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []


def test_migration_006_keeps_existing_jobs_with_empty_usual_hours(scratch_schema):
    conn = scratch_schema.conn
    make_pre_006_db(conn)
    conn.execute("INSERT INTO jobs (name, pay_type, color) VALUES ('Momentum', 'salary', NULL), ('Uber', 'per_gig', '#0e7c86')")

    conn.execute(MIGRATION_006.read_text())

    rows = conn.execute("SELECT name, color, usual_start, usual_end FROM jobs ORDER BY id").fetchall()
    assert rows == [
        {"name": "Momentum", "color": None, "usual_start": None, "usual_end": None},
        {"name": "Uber", "color": "#0e7c86", "usual_start": None, "usual_end": None},
    ]


@pytest.mark.parametrize("values", ["'08:00', NULL", "NULL, '16:00'", "'08:00', '08:00'"], ids=["start only", "end only", "equal"])
def test_jobs_table_rejects_invalid_usual_hours(scratch_schema, values):
    conn = scratch_schema.conn
    load_schema(conn)

    with pytest.raises(psycopg.errors.CheckViolation):
        conn.execute(f"INSERT INTO jobs (name, pay_type, usual_start, usual_end) VALUES ('X', 'salary', {values})")


# --- 007: owners (user_id) and row level security -------------------------------

MIGRATION_007 = BACKEND / "migrations" / "007_add_user_id.sql"
OWNED_TABLES = ("jobs", "shifts", "events")


def make_pre_007_db(conn):
    """schema.sql without owners or RLS, as dev and prod have it before 007."""
    load_schema(conn)
    expected = schema_check.snapshot(conn, conn.execute("SELECT current_schema() AS s").fetchone()["s"])
    for table in OWNED_TABLES:
        conn.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
    conn.execute("DROP INDEX jobs_user_id_idx")
    conn.execute("DROP INDEX events_user_id_event_date_idx")
    conn.execute("ALTER TABLE jobs DROP COLUMN user_id")
    conn.execute("ALTER TABLE events DROP COLUMN user_id")
    return expected


def rls_enabled(conn, table):
    return conn.execute(
        "SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass(%s)", (table,)
    ).fetchone()["relrowsecurity"]


def test_migration_007_matches_schema_sql_enables_rls_and_is_rerunnable(scratch_schema):
    conn = scratch_schema.conn
    expected = make_pre_007_db(conn)

    for _ in range(2):
        conn.execute(MIGRATION_007.read_text())

    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []
    assert [rls_enabled(conn, t) for t in OWNED_TABLES] == [True, True, True]


def test_schema_sql_enables_rls_on_every_table(scratch_schema):
    conn = scratch_schema.conn
    load_schema(conn)

    assert [rls_enabled(conn, t) for t in OWNED_TABLES] == [True, True, True]


def test_migration_007_keeps_existing_rows_without_an_owner(scratch_schema):
    conn = scratch_schema.conn
    make_pre_007_db(conn)
    job_id = conn.execute("INSERT INTO jobs (name, pay_type) VALUES ('Valet', 'hourly') RETURNING id").fetchone()["id"]
    conn.execute("INSERT INTO shifts (job_id, shift_date, planned_minutes) VALUES (%s, '2026-12-14', 60)", (job_id,))
    conn.execute("INSERT INTO events (title, event_date, start_time, planned_minutes) VALUES ('Study', '2026-12-15', '18:00', 60)")

    conn.execute(MIGRATION_007.read_text())

    assert conn.execute("SELECT user_id FROM jobs").fetchall() == [{"user_id": None}]
    assert conn.execute("SELECT user_id FROM events").fetchall() == [{"user_id": None}]
    assert conn.execute("SELECT count(*) AS n FROM shifts").fetchone()["n"] == 1


@pytest.mark.parametrize("table", ["jobs", "events"])
def test_owner_must_be_a_real_user_and_deleting_the_user_deletes_their_rows(scratch_schema, table):
    conn = scratch_schema.conn
    load_schema(conn)
    user = "11111111-1111-1111-1111-111111111111"
    insert = {
        "jobs": "INSERT INTO jobs (name, pay_type, user_id) VALUES ('X', 'hourly', %s)",
        "events": "INSERT INTO events (title, event_date, start_time, planned_minutes, user_id) VALUES ('X', '2026-12-15', '18:00', 60, %s)",
    }[table]

    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        conn.execute(insert, (user,))

    conn.execute("INSERT INTO auth.users (id) VALUES (%s)", (user,))
    conn.execute(insert, (user,))
    conn.execute("DELETE FROM auth.users WHERE id = %s", (user,))
    assert conn.execute(f"SELECT count(*) AS n FROM {table}").fetchone()["n"] == 0


# --- 008: user_id becomes required ----------------------------------------------

MIGRATION_008 = BACKEND / "migrations" / "008_require_user_id.sql"
USER = "11111111-1111-1111-1111-111111111111"


def make_pre_008_db(conn):
    """schema.sql with owners optional, as dev and prod have it after 007."""
    load_schema(conn)
    conn.execute("INSERT INTO auth.users (id) VALUES (%s) ON CONFLICT DO NOTHING", (USER,))


def test_migration_008_matches_schema_sql_and_is_rerunnable(scratch_schema):
    conn = scratch_schema.conn
    conn.execute(SCHEMA_SQL.read_text())
    expected = schema_check.snapshot(conn, scratch_schema.name)
    conn.execute("ALTER TABLE jobs ALTER COLUMN user_id DROP NOT NULL")
    conn.execute("ALTER TABLE events ALTER COLUMN user_id DROP NOT NULL")

    for _ in range(2):
        conn.execute(MIGRATION_008.read_text())

    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []


def test_migration_008_refuses_while_any_job_or_event_has_no_owner_and_changes_nothing(scratch_schema):
    conn = scratch_schema.conn
    make_pre_008_db(conn)
    conn.execute("INSERT INTO jobs (name, pay_type, user_id) VALUES ('Mine', 'hourly', %s)", (USER,))
    conn.execute("INSERT INTO events (title, event_date, start_time, planned_minutes) VALUES ('Orphan', '2026-12-15', '18:00', 60)")

    with pytest.raises(psycopg.errors.RaiseException, match="1 job/event row"):
        conn.execute(MIGRATION_008.read_text())

    nullable = conn.execute(
        "SELECT table_name FROM information_schema.columns "
        "WHERE table_schema = current_schema() AND column_name = 'user_id' AND is_nullable = 'YES' ORDER BY 1"
    ).fetchall()
    assert [r["table_name"] for r in nullable] == ["events", "jobs"]


def test_migration_008_succeeds_once_every_row_is_claimed_and_keeps_the_rows(scratch_schema):
    conn = scratch_schema.conn
    make_pre_008_db(conn)
    conn.execute("INSERT INTO jobs (name, pay_type) VALUES ('Old job', 'hourly')")
    conn.execute("INSERT INTO events (title, event_date, start_time, planned_minutes) VALUES ('Old event', '2026-12-15', '18:00', 60)")
    conn.execute("UPDATE jobs SET user_id = %s WHERE user_id IS NULL", (USER,))
    conn.execute("UPDATE events SET user_id = %s WHERE user_id IS NULL", (USER,))

    conn.execute(MIGRATION_008.read_text())

    assert conn.execute("SELECT count(*) AS n FROM jobs").fetchone()["n"] == 1
    assert conn.execute("SELECT count(*) AS n FROM events").fetchone()["n"] == 1
    with pytest.raises(psycopg.errors.NotNullViolation):
        conn.execute("INSERT INTO jobs (name, pay_type) VALUES ('No owner', 'hourly')")


def test_schema_sql_requires_an_owner(scratch_schema):
    conn = scratch_schema.conn
    conn.execute(SCHEMA_SQL.read_text())

    with pytest.raises(psycopg.errors.NotNullViolation):
        conn.execute("INSERT INTO events (title, event_date, start_time, planned_minutes) VALUES ('X', '2026-12-15', '18:00', 60)")


# --- 009: salary_amount and job_type_detail -------------------------------------

MIGRATION_009 = BACKEND / "migrations" / "009_jobs_salary_amount_and_job_type_detail.sql"


def make_pre_009_db(conn, name):
    """schema.sql without the two 009 columns. Returns the schema.sql snapshot."""
    load_schema(conn)
    expected = schema_check.snapshot(conn, name)
    conn.execute("ALTER TABLE jobs DROP COLUMN salary_amount")
    conn.execute("ALTER TABLE jobs DROP COLUMN job_type_detail")
    return expected


def test_migration_009_matches_schema_sql_and_is_rerunnable(scratch_schema):
    # Arrange
    conn = scratch_schema.conn
    expected = make_pre_009_db(conn, scratch_schema.name)

    # Act: run it twice
    conn.execute(MIGRATION_009.read_text())
    conn.execute(MIGRATION_009.read_text())

    # Assert
    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []


def test_migration_009_moves_a_salary_into_its_own_column_and_leaves_other_jobs(scratch_schema):
    # Arrange: salary jobs used to keep their yearly amount in hourly_rate
    conn = scratch_schema.conn
    make_pre_009_db(conn, scratch_schema.name)
    conn.execute(
        "INSERT INTO jobs (name, pay_type, hourly_rate) VALUES "
        "('Momentum', 'salary', 60000), ('Sams Club', 'hourly', 18), ('Valet', 'per_gig', NULL), ('Empty salary', 'salary', NULL)"
    )

    # Act: twice, the second run must not move anything again
    conn.execute(MIGRATION_009.read_text())
    conn.execute(MIGRATION_009.read_text())

    # Assert
    rows = conn.execute("SELECT name, hourly_rate, salary_amount FROM jobs ORDER BY id").fetchall()
    assert [(r["name"], r["hourly_rate"], r["salary_amount"]) for r in rows] == [
        ("Momentum", None, Decimal("60000.00")),
        ("Sams Club", Decimal("18.00"), None),
        ("Valet", None, None),
        ("Empty salary", None, None),
    ]


# --- 010: weekly schedule ---------------------------------------------------------

MIGRATION_010 = BACKEND / "migrations" / "010_weekly_schedule.sql"


def make_pre_010_db(conn, name):
    """schema.sql without the 010 columns and constraints. Returns the schema.sql snapshot."""
    load_schema(conn)
    expected = schema_check.snapshot(conn, name)
    conn.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_work_days_need_hours_check")
    conn.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_work_days_check")
    conn.execute("ALTER TABLE jobs DROP COLUMN work_days")
    conn.execute("ALTER TABLE jobs DROP COLUMN schedule_filled_until")
    conn.execute("ALTER TABLE shifts DROP COLUMN auto_generated")
    return expected


def test_migration_010_matches_schema_sql_and_is_rerunnable(scratch_schema):
    conn = scratch_schema.conn
    expected = make_pre_010_db(conn, scratch_schema.name)

    conn.execute(MIGRATION_010.read_text())
    conn.execute(MIGRATION_010.read_text())

    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []


def test_migration_010_keeps_existing_rows_with_no_schedule(scratch_schema):
    conn = scratch_schema.conn
    make_pre_010_db(conn, scratch_schema.name)
    conn.execute("INSERT INTO jobs (name, pay_type) VALUES ('Valet', 'per_gig')")
    conn.execute(
        "INSERT INTO shifts (job_id, shift_date, planned_minutes) VALUES (1, '2026-12-23', 60)"
    )

    conn.execute(MIGRATION_010.read_text())

    job = conn.execute("SELECT work_days, schedule_filled_until FROM jobs").fetchone()
    shift = conn.execute("SELECT auto_generated FROM shifts").fetchone()
    assert job["work_days"] == [] and job["schedule_filled_until"] is None
    assert shift["auto_generated"] is False


# --- 011: pay schedule --------------------------------------------------------------

MIGRATION_011 = BACKEND / "migrations" / "011_pay_schedule.sql"


def undo_012(conn):
    """Take a schema.sql database back to how 011 left it (next_payday, no 012 additions)."""
    conn.execute("DROP TABLE paydays")
    for name in ("jobs_tips_paid_check", "jobs_check_needs_payday_check", "jobs_check_amounts_check",
                 "jobs_last_payday_check", "jobs_pay_frequency_check"):
        conn.execute(f"ALTER TABLE jobs DROP CONSTRAINT {name}")
    for column in ("check_take_home", "check_gross", "tips_paid"):
        conn.execute(f"ALTER TABLE jobs DROP COLUMN {column}")
    conn.execute("ALTER TABLE jobs RENAME COLUMN last_payday TO next_payday")
    conn.execute(
        "ALTER TABLE jobs ADD CONSTRAINT jobs_pay_frequency_check "
        "CHECK (pay_frequency IN ('weekly', 'biweekly', 'semimonthly', 'monthly'))"
    )
    conn.execute(
        "ALTER TABLE jobs ADD CONSTRAINT jobs_payday_pair_check "
        "CHECK ((pay_frequency IS NULL) = (next_payday IS NULL))"
    )


def make_pre_011_db(conn, name):
    """schema.sql without 011 and 012. Returns the schema.sql snapshot."""
    load_schema(conn)
    expected = schema_check.snapshot(conn, name)
    undo_012(conn)
    conn.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_payday_pair_check")
    conn.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_pay_frequency_check")
    conn.execute("ALTER TABLE jobs DROP COLUMN pay_frequency")
    conn.execute("ALTER TABLE jobs DROP COLUMN next_payday")
    return expected


def test_migration_011_then_012_match_schema_sql_and_are_rerunnable(scratch_schema):
    conn = scratch_schema.conn
    expected = make_pre_011_db(conn, scratch_schema.name)

    for _ in range(2):
        conn.execute(MIGRATION_011.read_text())
    for _ in range(2):
        conn.execute(MIGRATION_012.read_text())

    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []


def test_migration_011_keeps_existing_jobs_without_a_pay_schedule(scratch_schema):
    conn = scratch_schema.conn
    make_pre_011_db(conn, scratch_schema.name)
    conn.execute("INSERT INTO jobs (name, pay_type) VALUES ('Valet', 'per_gig')")

    conn.execute(MIGRATION_011.read_text())

    job = conn.execute("SELECT pay_frequency, next_payday FROM jobs").fetchone()
    assert job["pay_frequency"] is None and job["next_payday"] is None


# --- 012: how a job pays, last payday, take-home, paydays ----------------------------

MIGRATION_012 = BACKEND / "migrations" / "012_pay_how_and_paydays.sql"


def make_pre_012_db(conn, name):
    """schema.sql as 011 left it. Returns the schema.sql snapshot."""
    load_schema(conn)
    expected = schema_check.snapshot(conn, name)
    undo_012(conn)
    return expected


def test_migration_012_matches_schema_sql_and_is_rerunnable(scratch_schema):
    conn = scratch_schema.conn
    expected = make_pre_012_db(conn, scratch_schema.name)

    conn.execute(MIGRATION_012.read_text())
    conn.execute(MIGRATION_012.read_text())

    assert schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name)) == []


def test_migration_012_keeps_the_saved_payday_and_maps_tips(scratch_schema):
    conn = scratch_schema.conn
    make_pre_012_db(conn, scratch_schema.name)
    conn.execute(
        "INSERT INTO jobs (name, pay_type, gets_tips, pay_frequency, next_payday) VALUES "
        "('Sams Club', 'hourly', FALSE, 'biweekly', '2026-12-31'), ('Valet', 'per_gig', TRUE, NULL, NULL)"
    )

    conn.execute(MIGRATION_012.read_text())
    conn.execute(MIGRATION_012.read_text())

    rows = conn.execute(
        "SELECT name, pay_frequency, last_payday, tips_paid, check_take_home FROM jobs ORDER BY id"
    ).fetchall()
    assert [(r["name"], r["pay_frequency"], str(r["last_payday"]) if r["last_payday"] else None, r["tips_paid"], r["check_take_home"])
            for r in rows] == [
        ("Sams Club", "biweekly", "2026-12-31", "none", None),
        ("Valet", None, None, "cash", None),
    ]
