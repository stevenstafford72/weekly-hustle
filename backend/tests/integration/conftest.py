"""Fixtures for integration tests: a real Postgres (Docker) behind the real API.

Only tests under tests/integration/ see these fixtures. Unit tests cannot reach
the database, even by accident.
"""

import os
import uuid
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql
from psycopg.rows import dict_row

from auth_stub import AUTH_STUB_SQL, USER_A, USER_B
from db_guard import UnsafeTestDatabaseUrl, ensure_safe_test_db_url
from main import app, get_current_user, get_db

SCHEMA_SQL = Path(__file__).resolve().parents[2] / "schema.sql"
START_DB_HINT = "docker compose -f docker-compose.test.yml up -d --wait"


@pytest.fixture(scope="session")
def test_db_url():
    """The test database URL, checked by the safety guard before anything connects."""
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        pytest.skip(
            "TEST_DATABASE_URL is not set. Add it to .env (see .env.example) "
            f"and start the test DB: {START_DB_HINT}"
        )
    try:
        ensure_safe_test_db_url(url)
    except UnsafeTestDatabaseUrl as exc:
        # pytest.exit stops the WHOLE run: no test gets a chance to touch the DB.
        pytest.exit(str(exc), returncode=1)
    return url


@pytest.fixture(scope="session")
def _schema(test_db_url):
    """Rebuild the tables from schema.sql once per run.

    The test DB then matches schema.sql exactly, so a broken or drifting
    schema.sql fails the tests instead of going unnoticed.
    """
    schema = SCHEMA_SQL.read_text()
    try:
        # connect_timeout: with the container stopped, Windows silently drops the
        # connection attempt. Without a timeout the run would hang instead of
        # telling you to start Docker.
        with psycopg.connect(test_db_url, autocommit=True, connect_timeout=5) as conn:
            conn.execute(AUTH_STUB_SQL)
            conn.execute("DROP SCHEMA public CASCADE")
            conn.execute("CREATE SCHEMA public")
            conn.execute(schema)
    except psycopg.OperationalError:
        pytest.exit(
            f"Cannot reach the test database. Start it with: {START_DB_HINT}",
            returncode=1,
        )


@pytest.fixture(autouse=True)
def clean_tables(_schema, test_db_url):
    """Empty every table BEFORE each test so each one starts from a clean slate.

    Before (not after) so a failing test leaves its data behind to inspect.
    TRUNCATE rather than a rolled-back transaction because the API handlers open
    their own connections and commit. RESTART IDENTITY makes ids start at 1.
    """
    with psycopg.connect(test_db_url, autocommit=True) as conn:
        conn.execute("TRUNCATE auth.users, jobs, shifts, events RESTART IDENTITY CASCADE")
        # Stand-ins for two Supabase accounts (jobs and events point at auth.users)
        conn.execute("INSERT INTO auth.users (id) VALUES (%s), (%s)", (USER_A, USER_B))


@pytest.fixture
def user_a():
    return USER_A


@pytest.fixture
def user_b():
    return USER_B


@pytest.fixture
def signed_in():
    """Who the `client` is signed in as: {"user": id}. A test switches user by
    assigning signed_in["user"] = USER_B before its next request."""
    return {"user": USER_A}


def _use_test_db(test_db_url):
    def get_test_db():
        with psycopg.connect(test_db_url, row_factory=dict_row) as conn:
            yield conn

    app.dependency_overrides[get_db] = get_test_db


@pytest.fixture
def client(test_db_url, signed_in):
    """A TestClient signed in as USER_A (see `signed_in`), with API connections
    going to the test DB, not DATABASE_URL. The token check is replaced here;
    tests/unit/test_auth.py covers the real one."""
    _use_test_db(test_db_url)
    app.dependency_overrides[get_current_user] = lambda: signed_in["user"]
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def anonymous_client(test_db_url):
    """A TestClient with the REAL token check and no token: every endpoint but / must say 401."""
    _use_test_db(test_db_url)
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def db(test_db_url):
    """A direct connection to the test DB, for arranging and checking data."""
    with psycopg.connect(test_db_url, autocommit=True, row_factory=dict_row) as conn:
        yield conn


JOB_COLUMNS = "id, name, job_type, job_type_detail, pay_type, hourly_rate, salary_amount, gets_tips, color, notes, usual_start, usual_end, work_days, pay_frequency, last_payday, check_take_home, check_gross, tips_paid"


@pytest.fixture
def insert_job(db):
    """Factory: insert a job straight into the DB with SQL and return the stored row.

    Arranging with SQL (not POST /jobs) means a bug in POST can't break the
    tests of GET, PUT and DELETE.
    """

    def _insert(**overrides):
        values = {
            "name": "Dog walking",
            "job_type": "other",
            "job_type_detail": None,
            "pay_type": "hourly",
            "hourly_rate": Decimal("15.00"),
            "salary_amount": None,
            "gets_tips": False,
            "color": None,
            "notes": "",
            "usual_start": None,
            "usual_end": None,
            "work_days": [],
            "pay_frequency": None,
            "last_payday": None,
            "check_take_home": None,
            "check_gross": None,
            "tips_paid": "none",
            "user_id": USER_A,
        }
        values.update(overrides)
        return db.execute(
            f"""
            INSERT INTO jobs (name, job_type, job_type_detail, pay_type, hourly_rate, salary_amount,
                              gets_tips, color, notes, usual_start, usual_end, work_days, pay_frequency, last_payday,
                              check_take_home, check_gross, tips_paid, user_id)
            VALUES (%(name)s, %(job_type)s, %(job_type_detail)s, %(pay_type)s, %(hourly_rate)s, %(salary_amount)s,
                    %(gets_tips)s, %(color)s, %(notes)s, %(usual_start)s, %(usual_end)s, %(work_days)s::smallint[], %(pay_frequency)s, %(last_payday)s,
                    %(check_take_home)s, %(check_gross)s, %(tips_paid)s, %(user_id)s)
            RETURNING {JOB_COLUMNS}
            """,
            values,
        ).fetchone()

    return _insert


EVENT_COLUMNS = "id, title, event_date, start_time, planned_minutes, color, notes"


@pytest.fixture
def insert_event(db):
    """Factory: insert an event straight into the DB with SQL and return the stored row."""

    def _insert(**overrides):
        values = {
            "title": "Study session",
            "event_date": "2026-12-15",
            "start_time": "18:00",
            "planned_minutes": 120,
            "color": None,
            "notes": "",
            "user_id": USER_A,
        }
        values.update(overrides)
        return db.execute(
            f"""
            INSERT INTO events (title, event_date, start_time, planned_minutes, color, notes, user_id)
            VALUES (%(title)s, %(event_date)s, %(start_time)s, %(planned_minutes)s, %(color)s, %(notes)s, %(user_id)s)
            RETURNING {EVENT_COLUMNS}
            """,
            values,
        ).fetchone()

    return _insert


@dataclass
class Scratch:
    """A throwaway schema in the test DB: its connection and its name."""

    conn: psycopg.Connection
    name: str


@pytest.fixture
def scratch_schema(test_db_url):
    """An empty schema of its own, with search_path pointing at it.

    Lets a test build tables from schema.sql or an old migration state without
    touching the `public` tables the other tests use. Dropped afterwards.
    """
    name = f"scratch_{uuid.uuid4().hex[:8]}"
    with psycopg.connect(test_db_url, autocommit=True, row_factory=dict_row) as conn:
        conn.execute(AUTH_STUB_SQL)
        conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(name)))
        conn.execute(sql.SQL("SET search_path TO {}").format(sql.Identifier(name)))
        try:
            yield Scratch(conn, name)
        finally:
            conn.execute("SET search_path TO public")
            conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(name)))
