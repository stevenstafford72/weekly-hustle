"""schema_check.py against a real Postgres: schema.sql, the migrations and the checker agree."""

from pathlib import Path

import schema_check

BACKEND = Path(__file__).resolve().parents[2]
SCHEMA_SQL = BACKEND / "schema.sql"
MIGRATIONS = sorted((BACKEND / "migrations").glob("*.sql"))


def test_schema_sql_already_contains_every_migration(scratch_schema):
    # Arrange: a fresh database built from schema.sql
    conn = scratch_schema.conn
    conn.execute(SCHEMA_SQL.read_text())
    before = schema_check.snapshot(conn, scratch_schema.name)

    # Act: apply every migration on top (they are idempotent)
    for migration in MIGRATIONS:
        conn.execute(migration.read_text())
    after = schema_check.snapshot(conn, scratch_schema.name)

    # Assert: nothing changed, so schema.sql was updated with each migration
    assert schema_check.diff(before, after) == []


def test_checker_reports_a_foreign_key_missing_on_delete_cascade(scratch_schema):
    # Arrange: this is the #40 drift (prod's FK has no ON DELETE CASCADE)
    conn = scratch_schema.conn
    conn.execute(SCHEMA_SQL.read_text())
    expected = schema_check.snapshot(conn, scratch_schema.name)
    conn.execute("ALTER TABLE shifts DROP CONSTRAINT shifts_job_id_fkey")
    conn.execute("ALTER TABLE shifts ADD CONSTRAINT shifts_job_id_fkey FOREIGN KEY (job_id) REFERENCES jobs(id)")

    # Act
    problems = schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name))

    # Assert
    assert any("ON DELETE CASCADE" in p and p.startswith("missing in target") for p in problems)
    assert any("FOREIGN KEY (job_id) REFERENCES jobs(id)" in p and p.startswith("extra in target") for p in problems)


def test_checker_reports_a_missing_column(scratch_schema):
    # Arrange: a database from before migration 001 (no color column)
    conn = scratch_schema.conn
    conn.execute(SCHEMA_SQL.read_text())
    expected = schema_check.snapshot(conn, scratch_schema.name)
    conn.execute("ALTER TABLE jobs DROP COLUMN color")

    # Act
    problems = schema_check.diff(expected, schema_check.snapshot(conn, scratch_schema.name))

    # Assert
    assert problems == ["missing in target: column jobs.color (text)"]


def test_test_database_matches_a_fresh_build_of_schema_sql(test_db_url, _schema):
    # Arrange: the test DB's public schema was built from schema.sql by the _schema fixture
    import psycopg
    from psycopg.rows import dict_row

    reference = schema_check.build_reference(test_db_url)

    # Act
    with psycopg.connect(test_db_url, row_factory=dict_row) as conn:
        actual = schema_check.snapshot(conn, "public")

    # Assert
    assert schema_check.diff(reference, actual) == []
