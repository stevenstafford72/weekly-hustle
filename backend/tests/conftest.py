"""Shared test setup for the whole backend test suite.

pytest loads this file automatically before collecting any test module, so the
code at the top runs before any test does `import main`.
"""

import os
import re
from pathlib import Path

import pytest
from dotenv import load_dotenv

# --- Safety: tests must never see the real database URL -----------------------
# main.py calls load_dotenv(), which only fills in variables that are NOT already
# set. Setting DATABASE_URL here first means the real value in .env is never
# loaded during a test run. The host ".invalid" is reserved and can never
# resolve, so even an accidental connection attempt fails instead of reaching
# Supabase. Integration tests (Phase 2) use TEST_DATABASE_URL instead.
os.environ["DATABASE_URL"] = "postgresql://tests-must-not-connect@db.invalid:5432/none"

# Tokens are verified against this project URL; no test ever contacts it.
os.environ["SUPABASE_URL"] = "https://tests.invalid"

# Load .env AFTER the line above so TEST_DATABASE_URL becomes available. load_dotenv
# never overwrites a variable that is already set, so the real DATABASE_URL in .env
# is ignored and the dev database stays unreachable from tests.
load_dotenv()

TESTS_DIR = Path(__file__).parent
SCHEMA_SQL = TESTS_DIR.parent / "schema.sql"


# --- Markers by folder ---------------------------------------------------------
def pytest_collection_modifyitems(config, items):
    """Mark each test by the folder it lives in, so no file can forget its marker.

    tests/unit/...        -> @pytest.mark.unit
    tests/integration/... -> @pytest.mark.integration
    """
    for item in items:
        top_folder = item.path.relative_to(TESTS_DIR).parts[0]
        if top_folder == "unit":
            item.add_marker(pytest.mark.unit)
        elif top_folder == "integration":
            item.add_marker(pytest.mark.integration)


# --- Payload factories ---------------------------------------------------------
# Function-scoped fixtures run fresh for every test, so each test gets its own
# dict and can change one field without affecting any other test.
@pytest.fixture
def job_payload():
    """The smallest valid JobCreate payload: only the required fields."""
    return {"name": "Dog walking", "pay_type": "hourly"}


@pytest.fixture
def shift_payload():
    """The smallest valid ShiftCreate payload: only the required fields."""
    return {"job_id": 1, "shift_date": "2026-12-14", "planned_minutes": 60}


@pytest.fixture
def event_payload():
    """The smallest valid EventCreate payload: only the required fields."""
    return {"title": "Study session", "event_date": "2026-12-15", "start_time": "18:00", "planned_minutes": 120}


@pytest.fixture
def schema_check_choices():
    """Return the allowed values from a `CHECK (<column> IN (...))` in schema.sql.

    Used to prove the Pydantic Literal types and the SQL CHECK constraints agree.
    """
    schema = SCHEMA_SQL.read_text()

    def _choices(column):
        match = re.search(rf"CHECK \({column} IN \(([^)]*)\)\)", schema)
        assert match, f"No CHECK ({column} IN (...)) found in {SCHEMA_SQL}"
        return set(re.findall(r"'([^']*)'", match.group(1)))

    return _choices
