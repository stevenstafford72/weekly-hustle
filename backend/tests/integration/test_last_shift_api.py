"""Integration tests for GET /jobs/{id}/last-shift: which past shift's hours to suggest.

2026-12-18 is a Friday. Data is arranged with SQL, never through another endpoint.
"""

import pytest

FRIDAY = "2026-12-18"


@pytest.fixture
def add_shift(db):
    def _add(job_id, shift_date, start="17:00", end="21:00", minutes=240, status="planned"):
        db.execute(
            "INSERT INTO shifts (job_id, shift_date, start_time, end_time, planned_minutes, status) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (job_id, shift_date, start, end, minutes, status),
        )

    return _add


def ask(client, job_id, before=FRIDAY):
    return client.get(f"/jobs/{job_id}/last-shift", params={"before": before})


def test_returns_the_last_same_weekday_shift(client, insert_job, add_shift):
    job = insert_job()
    add_shift(job["id"], "2026-12-11", "17:00", "21:00", 240)

    response = ask(client, job["id"])

    assert response.status_code == 200
    assert response.json() == {
        "shift_date": "2026-12-11",
        "start_time": "17:00:00",
        "end_time": "21:00:00",
        "planned_minutes": 240,
    }


def test_last_friday_wins_over_a_more_recent_saturday(client, insert_job, add_shift):
    job = insert_job()
    add_shift(job["id"], "2026-12-11", "17:00", "21:00", 240)  # Friday
    add_shift(job["id"], "2026-12-12", "09:00", "12:00", 180)  # Saturday, more recent

    assert ask(client, job["id"]).json()["shift_date"] == "2026-12-11"


def test_a_skipped_friday_uses_the_friday_before_it(client, insert_job, add_shift):
    job = insert_job()
    add_shift(job["id"], "2026-12-04", "16:00", "20:00", 240)  # two Fridays ago
    add_shift(job["id"], "2026-12-15", "09:00", "12:00", 180)  # Tuesday, nothing on 12-11

    assert ask(client, job["id"]).json()["shift_date"] == "2026-12-04"


def test_with_no_same_weekday_the_latest_shift_of_any_day_is_used(client, insert_job, add_shift):
    job = insert_job()
    add_shift(job["id"], "2026-12-08", "09:00", "12:00", 180)  # Tuesday
    add_shift(job["id"], "2026-12-12", "10:00", "14:00", 240)  # Saturday, latest

    assert ask(client, job["id"]).json()["shift_date"] == "2026-12-12"


def test_a_cancelled_friday_is_skipped(client, insert_job, add_shift):
    job = insert_job()
    add_shift(job["id"], "2026-12-04", "16:00", "20:00", 240)
    add_shift(job["id"], "2026-12-11", "17:00", "21:00", 240, status="cancelled")

    assert ask(client, job["id"]).json()["shift_date"] == "2026-12-04"


def test_a_completed_shift_counts_like_a_planned_one(client, insert_job, add_shift):
    job = insert_job()
    add_shift(job["id"], "2026-12-11", status="completed")

    assert ask(client, job["id"]).json()["shift_date"] == "2026-12-11"


def test_another_jobs_shifts_are_never_used(client, insert_job, add_shift):
    mine = insert_job(name="Sams Club")
    other = insert_job(name="Valet")
    add_shift(other["id"], "2026-12-11")

    assert ask(client, mine["id"]).json() is None


def test_a_job_with_no_shifts_returns_null(client, insert_job):
    job = insert_job()

    response = ask(client, job["id"])

    assert response.status_code == 200
    assert response.json() is None


def test_shifts_on_or_after_the_day_are_not_history(client, insert_job, add_shift):
    job = insert_job()
    add_shift(job["id"], FRIDAY)  # the day being planned
    add_shift(job["id"], "2026-12-25")  # a later Friday

    assert ask(client, job["id"]).json() is None


def test_a_shift_with_no_time_is_skipped(client, db, insert_job):
    job = insert_job()
    db.execute("INSERT INTO shifts (job_id, shift_date, planned_minutes) VALUES (%s, '2026-12-11', 60)", (job["id"],))

    assert ask(client, job["id"]).json() is None


def test_an_unknown_job_returns_404(client):
    assert ask(client, 999).status_code == 404


def test_before_is_required(client, insert_job):
    job = insert_job()

    assert client.get(f"/jobs/{job['id']}/last-shift").status_code == 422
