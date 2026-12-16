"""The migration files must upgrade an old jobs table without losing data."""

from pathlib import Path

import psycopg
from psycopg.rows import dict_row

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


def test_migration_001_keeps_existing_jobs_and_sets_defaults(test_db_url):
    # Arrange: an old-shape jobs table in a scratch schema, with one row
    with psycopg.connect(test_db_url, autocommit=True, row_factory=dict_row) as conn:
        conn.execute("DROP SCHEMA IF EXISTS mig_test CASCADE")
        conn.execute("CREATE SCHEMA mig_test")
        conn.execute("SET search_path TO mig_test")
        try:
            conn.execute(OLD_JOBS_TABLE)
            conn.execute("INSERT INTO jobs (name, pay_type, hourly_rate) VALUES ('Old', 'hourly', 12)")

            # Act: run it twice to prove it is idempotent
            conn.execute(MIGRATION.read_text())
            conn.execute(MIGRATION.read_text())

            # Assert
            rows = conn.execute("SELECT name, color, job_type, gets_tips, notes FROM jobs").fetchall()
            assert rows == [{"name": "Old", "color": None, "job_type": "other", "gets_tips": False, "notes": ""}]
        finally:
            conn.execute("SET search_path TO public")
            conn.execute("DROP SCHEMA mig_test CASCADE")
