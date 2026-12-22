"""Integration tests for POST, PATCH and DELETE /shifts against a real Postgres.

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


def test_create_shift_for_a_missing_job_is_a_404_and_stores_nothing(client, db):
    body = {"job_id": 999, "shift_date": "2026-12-18", "planned_minutes": 60}

    response = client.post("/shifts", json=body)

    assert response.status_code == 404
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


# --- PATCH /shifts/{id} -------------------------------------------------------


@pytest.fixture
def stored_shift(db, insert_job):
    """A shift that already has pay, tips and a status, arranged with SQL."""
    job = insert_job()
    return db.execute(
        """
        INSERT INTO shifts (job_id, shift_date, start_time, end_time, planned_minutes, actual_minutes, pay_amount, tips, status)
        VALUES (%s, '2026-12-18', '09:00', '13:00', 240, 230, 82.50, 6.25, 'completed')
        RETURNING id, job_id
        """,
        (job["id"],),
    ).fetchone()


def read_shift(db, shift_id):
    return db.execute(
        """
        SELECT shift_date::text AS d, start_time::text AS s, end_time::text AS e, planned_minutes,
               actual_minutes, pay_amount::text AS pay, tips::text AS tips, status
        FROM shifts WHERE id = %s
        """,
        (shift_id,),
    ).fetchone()


def test_patch_changes_the_hours_and_keeps_pay_tips_and_status(client, db, stored_shift):
    response = client.patch(
        f"/shifts/{stored_shift['id']}",
        json={"start_time": "10:30", "end_time": "14:30", "planned_minutes": 240},
    )

    assert response.status_code == 200
    assert response.json()["start_time"] == "10:30:00"
    assert response.json()["end_time"] == "14:30:00"
    assert read_shift(db, stored_shift["id"]) == {
        "d": "2026-12-18", "s": "10:30:00", "e": "14:30:00", "planned_minutes": 240,
        "actual_minutes": 230, "pay": "82.50", "tips": "6.25", "status": "completed",
    }


def test_patch_can_change_the_status_and_pay_alone(client, db, stored_shift):
    response = client.patch(f"/shifts/{stored_shift['id']}", json={"status": "cancelled", "pay_amount": "0"})

    assert response.status_code == 200
    stored = read_shift(db, stored_shift["id"])
    assert (stored["status"], stored["pay"], stored["s"], stored["planned_minutes"]) == ("cancelled", "0.00", "09:00:00", 240)


def test_patch_can_clear_the_pay(client, db, stored_shift):
    client.patch(f"/shifts/{stored_shift['id']}", json={"pay_amount": None})

    assert read_shift(db, stored_shift["id"])["pay"] is None


def test_patch_returns_the_whole_shift(client, stored_shift):
    body = client.patch(f"/shifts/{stored_shift['id']}", json={"planned_minutes": 120}).json()

    assert body["id"] == stored_shift["id"]
    assert body["job_id"] == stored_shift["job_id"]
    assert body["planned_minutes"] == 120
    assert body["status"] == "completed"


def test_patch_for_a_missing_shift_is_a_404(client):
    assert client.patch("/shifts/999", json={"planned_minutes": 60}).status_code == 404


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"status": "done"},
        {"planned_minutes": 0},
        {"tips": "-1"},
        {"start_time": "09:00"},
        {"planned_minutes": None},
    ],
    ids=["empty", "bad-status", "zero-minutes", "negative-tips", "start-without-end", "null-minutes"],
)
def test_patch_with_a_bad_body_is_a_422_and_changes_nothing(client, db, stored_shift, body):
    before = read_shift(db, stored_shift["id"])

    response = client.patch(f"/shifts/{stored_shift['id']}", json=body)

    assert response.status_code == 422
    assert read_shift(db, stored_shift["id"]) == before
