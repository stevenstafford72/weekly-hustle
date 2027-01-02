"""Integration tests for POST /schedule/fill (weekly schedules that make real shifts)."""

from datetime import date, time

import pytest

from auth_stub import USER_B

TODAY = "2026-12-23"  # a Wednesday


@pytest.fixture
def scheduled_job(insert_job):
    # Mon, Wed, Fri 8-4
    return insert_job(work_days=[0, 2, 4], usual_start=time(8), usual_end=time(16))


def shifts_of(db, job_id):
    return db.execute(
        "SELECT shift_date, planned_minutes, auto_generated FROM shifts WHERE job_id = %s ORDER BY shift_date",
        (job_id,),
    ).fetchall()


def fill(client, today=TODAY):
    response = client.post(f"/schedule/fill?today={today}")
    assert response.status_code == 200
    return response.json()["created"]


def test_fill_creates_shifts_for_nine_weeks(client, db, scheduled_job):
    created = fill(client)

    rows = shifts_of(db, scheduled_job["id"])
    assert created == len(rows) == 28
    assert rows[0]["shift_date"] == date(2026, 12, 23)
    assert rows[-1]["shift_date"] == date(2027, 2, 24)
    assert all(r["planned_minutes"] == 480 and r["auto_generated"] for r in rows)
    assert {r["shift_date"].weekday() for r in rows} == {0, 2, 4}


def test_fill_twice_adds_nothing(client, db, scheduled_job):
    fill(client)

    assert fill(client) == 0
    assert len(shifts_of(db, scheduled_job["id"])) == 28


def test_fill_later_tops_up_only_the_new_days(client, db, scheduled_job):
    fill(client)

    created = fill(client, today="2026-12-30")

    assert created == 3  # Feb 26, Mar 1, 3
    assert shifts_of(db, scheduled_job["id"])[-1]["shift_date"] == date(2027, 3, 3)


def test_a_deleted_shift_stays_deleted(client, db, scheduled_job):
    fill(client)
    db.execute("DELETE FROM shifts WHERE job_id = %s AND shift_date = %s", (scheduled_job["id"], date(2026, 12, 28)))

    fill(client)

    assert date(2026, 12, 28) not in [r["shift_date"] for r in shifts_of(db, scheduled_job["id"])]


def test_job_without_a_schedule_gets_nothing(client, db, insert_job):
    job = insert_job()

    assert fill(client) == 0
    assert shifts_of(db, job["id"]) == []


def test_changing_the_schedule_replaces_future_generated_shifts_only(client, db, scheduled_job):
    fill(client)
    own = db.execute(
        "INSERT INTO shifts (job_id, shift_date, start_time, end_time, planned_minutes) "
        "VALUES (%s, '2026-12-25', '10:00', '12:00', 120) RETURNING id",
        (scheduled_job["id"],),
    ).fetchone()
    body = {"name": "Dog walking", "pay_type": "hourly", "hourly_rate": "15.00",
            "usual_start": "09:00", "usual_end": "13:00", "work_days": [1]}
    assert client.put(f"/jobs/{scheduled_job['id']}", json=body).status_code == 200

    fill(client)

    rows = shifts_of(db, scheduled_job["id"])
    generated = [r for r in rows if r["auto_generated"]]
    assert {r["shift_date"].weekday() for r in generated} == {1}
    assert all(r["planned_minutes"] == 240 for r in generated)
    assert any(r["shift_date"] == date(2026, 12, 25) and not r["auto_generated"] for r in rows)
    assert own["id"]


def test_editing_a_generated_shift_makes_it_the_users_own(client, db, scheduled_job):
    fill(client)
    shift = shifts_of(db, scheduled_job["id"])[0]
    shift_id = db.execute("SELECT id FROM shifts WHERE job_id = %s ORDER BY shift_date LIMIT 1",
                          (scheduled_job["id"],)).fetchone()["id"]

    assert client.patch(f"/shifts/{shift_id}", json={"planned_minutes": 60}).status_code == 200

    row = db.execute("SELECT auto_generated FROM shifts WHERE id = %s", (shift_id,)).fetchone()
    assert row["auto_generated"] is False
    assert shift["auto_generated"] is True


def test_removing_the_schedule_cleans_up_future_generated_shifts(client, db, scheduled_job):
    fill(client)
    body = {"name": "Dog walking", "pay_type": "hourly", "hourly_rate": "15.00", "work_days": []}
    assert client.put(f"/jobs/{scheduled_job['id']}", json=body).status_code == 200

    fill(client)

    assert shifts_of(db, scheduled_job["id"]) == []


def test_an_existing_shift_at_the_same_time_is_not_doubled(client, db, scheduled_job):
    db.execute(
        "INSERT INTO shifts (job_id, shift_date, start_time, end_time, planned_minutes) "
        "VALUES (%s, '2026-12-23', '08:00', '16:00', 480)",
        (scheduled_job["id"],),
    )

    assert fill(client) == 27
    assert len([r for r in shifts_of(db, scheduled_job["id"]) if r["shift_date"] == date(2026, 12, 23)]) == 1


def test_fill_only_touches_the_signed_in_users_jobs(client, db, signed_in, scheduled_job):
    signed_in["user"] = USER_B

    assert fill(client) == 0
    assert shifts_of(db, scheduled_job["id"]) == []


def test_jobs_round_trip_work_days(client):
    body = {"name": "Momentum", "pay_type": "salary", "salary_amount": "52000",
            "usual_start": "08:00", "usual_end": "16:00", "work_days": [4, 0, 1]}

    created = client.post("/jobs", json=body).json()

    assert created["work_days"] == [0, 1, 4]
    assert client.get("/jobs").json()[0]["work_days"] == [0, 1, 4]
