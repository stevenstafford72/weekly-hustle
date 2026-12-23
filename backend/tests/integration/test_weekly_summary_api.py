"""Integration tests for GET /weekly-summary."""

from datetime import time
from decimal import Decimal

from auth_stub import USER_B

RANGE = "start=2026-12-21&end=2026-12-27&today=2026-12-23"


def add_shift(db, job_id, day, minutes=240, **cols):
    db.execute(
        "INSERT INTO shifts (job_id, shift_date, planned_minutes, status) VALUES (%s, %s, %s, %s)",
        (job_id, day, minutes, cols.get("status", "planned")),
    )


def test_summary_adds_up_the_weeks_shifts(client, db, insert_job):
    hustle = insert_job(hourly_rate=Decimal("20.00"))
    salary = insert_job(name="Momentum", pay_type="salary", hourly_rate=None, salary_amount=Decimal("52000"),
                        work_days=[0, 1, 2, 3, 4], usual_start=time(8), usual_end=time(16))
    add_shift(db, hustle["id"], "2026-12-21")
    add_shift(db, hustle["id"], "2026-12-25")
    add_shift(db, salary["id"], "2026-12-22", 480)
    add_shift(db, hustle["id"], "2026-12-30")  # next week: not counted

    body = client.get(f"/weekly-summary?{RANGE}").json()

    assert body["hustle"] == {"planned_cents": 16000, "made_cents": 8000, "shifts": 2}
    assert body["salary"]["workday_cents"] == 20000
    assert body["salary"]["made_cents"] == 20000
    assert body["total"] == {"planned_cents": 36000, "made_cents": 28000}


def test_summary_of_an_empty_account_is_zero(client):
    body = client.get(f"/weekly-summary?{RANGE}").json()

    assert body["salary"] is None
    assert body["total"] == {"planned_cents": 0, "made_cents": 0}


def test_summary_ignores_other_users_shifts(client, db, insert_job):
    theirs = insert_job(user_id=USER_B)
    add_shift(db, theirs["id"], "2026-12-21")

    body = client.get(f"/weekly-summary?{RANGE}").json()

    assert body["hustle"]["shifts"] == 0
