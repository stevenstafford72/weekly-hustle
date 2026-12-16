"""The migration files must upgrade an old jobs table without losing data."""

from pathlib import Path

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
    conn.execute(SCHEMA_SQL.read_text())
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
