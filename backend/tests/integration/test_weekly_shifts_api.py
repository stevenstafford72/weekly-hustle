"""Integration tests for GET /weekly-shifts against a real Postgres."""

RANGE = {"start": "2026-12-14", "end": "2026-12-20"}


def add_shift(db, job_id, shift_date="2026-12-15"):
    db.execute(
        "INSERT INTO shifts (job_id, shift_date, planned_minutes) VALUES (%s, %s, %s)",
        (job_id, shift_date, 60),
    )


def test_weekly_shifts_includes_the_job_color(client, db, insert_job):
    # Arrange
    job = insert_job(color="#e5484d")
    add_shift(db, job["id"])

    # Act
    response = client.get("/weekly-shifts", params=RANGE)

    # Assert
    assert response.status_code == 200
    assert [s["job_color"] for s in response.json()] == ["#e5484d"]


def test_weekly_shifts_includes_each_shifts_job_id_and_pay_type(client, db, insert_job):
    # Arrange: an hourly job and a salary job, each with a shift
    hourly = insert_job(name="Sams Club", pay_type="hourly")
    salary = insert_job(name="Momentum", pay_type="salary")
    add_shift(db, hourly["id"])
    add_shift(db, salary["id"])

    # Act
    response = client.get("/weekly-shifts", params=RANGE)

    # Assert
    assert response.status_code == 200
    rows = {s["job_name"]: s for s in response.json()}
    assert rows["Sams Club"]["pay_type"] == "hourly"
    assert rows["Sams Club"]["job_id"] == hourly["id"]
    assert rows["Momentum"]["pay_type"] == "salary"
    assert rows["Momentum"]["job_id"] == salary["id"]


def test_weekly_shifts_no_longer_returns_is_hustle(client, db, insert_job):
    # Arrange
    add_shift(db, insert_job()["id"])

    # Act
    response = client.get("/weekly-shifts", params=RANGE)

    # Assert
    assert "is_hustle" not in response.json()[0]


def test_weekly_shifts_job_color_is_null_when_the_job_has_none(client, db, insert_job):
    # Arrange
    job = insert_job(color=None)
    add_shift(db, job["id"])

    # Act
    response = client.get("/weekly-shifts", params=RANGE)

    # Assert
    assert response.json()[0]["job_color"] is None


def test_weekly_shifts_returns_what_was_made_tips_and_status(client, db, insert_job):
    job = insert_job()
    db.execute(
        "INSERT INTO shifts (job_id, shift_date, planned_minutes, pay_amount, tips, status) "
        "VALUES (%s, '2026-12-15', 60, 85.50, 12.25, 'completed')",
        (job["id"],),
    )
    add_shift(db, job["id"], "2026-12-16")

    rows = client.get("/weekly-shifts", params=RANGE).json()

    assert [(r["pay_amount"], r["tips"], r["status"]) for r in rows] == [
        (85.5, 12.25, "completed"),
        (None, 0, "planned"),
    ]


def test_weekly_shifts_returns_how_the_job_pays_tips(client, db, insert_job):
    cash = insert_job(name="Valet", tips_paid="cash")
    add_shift(db, cash["id"])

    rows = client.get("/weekly-shifts", params=RANGE).json()

    assert rows[0]["tips_paid"] == "cash"
