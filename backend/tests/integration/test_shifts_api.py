"""Integration tests for POST /shifts and DELETE /shifts/{id} against a real Postgres.

Data is arranged with SQL (insert_job / db), never through another endpoint.
"""

import psycopg
import pytest


@pytest.fixture
def shift_body(insert_job):
    """A valid shift for a job that exists in the test DB."""
    job = insert_job()
    return {
        "job_id": job["id"],
        "shift_date": "2026-12-18",
        "start_time": "17:00",
        "end_time": "21:00",
        "planned_minutes": 240,
    }


def count_shifts(db):
    return db.execute("SELECT count(*) AS n FROM shifts").fetchone()["n"]


# --- POST /shifts -------------------------------------------------------------


def test_create_shift_returns_201_with_the_new_id(client, shift_body):
    response = client.post("/shifts", json=shift_body)

    assert response.status_code == 201
    assert response.json()["id"] == 1
    assert response.json()["job_id"] == shift_body["job_id"]
    assert response.json()["shift_date"] == "2026-12-18"
    assert response.json()["planned_minutes"] == 240
    assert response.json()["status"] == "planned"


def test_create_shift_stores_it_on_that_day(client, db, shift_body):
    response = client.post("/shifts", json=shift_body)

    stored = db.execute(
        "SELECT shift_date::text AS d, start_time::text AS s, end_time::text AS e FROM shifts WHERE id = %s",
        (response.json()["id"],),
    ).fetchone()
    assert stored == {"d": "2026-12-18", "s": "17:00:00", "e": "21:00:00"}


def test_create_shift_for_a_missing_job_is_rejected_and_stores_nothing(client, db):
    # The foreign key rejects it; the test client re-raises server errors
    body = {"job_id": 999, "shift_date": "2026-12-18", "planned_minutes": 60}

    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        client.post("/shifts", json=body)

    assert count_shifts(db) == 0


def test_create_shift_with_zero_minutes_returns_422(client, db, shift_body):
    response = client.post("/shifts", json={**shift_body, "planned_minutes": 0})

    assert response.status_code == 422
    assert count_shifts(db) == 0


# --- DELETE /shifts/{id} ------------------------------------------------------


def test_delete_shift_returns_the_id_and_removes_the_row(client, db, shift_body):
    shift_id = client.post("/shifts", json=shift_body).json()["id"]

    response = client.delete(f"/shifts/{shift_id}")

    assert response.status_code == 200
    assert response.json() == {"deleted": shift_id}
    assert count_shifts(db) == 0


def test_delete_nonexistent_shift_returns_404(client):
    assert client.delete("/shifts/999").status_code == 404
