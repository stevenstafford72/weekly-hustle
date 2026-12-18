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


def test_weekly_shifts_says_whether_each_shift_is_a_side_hustle_or_main_job(client, db, insert_job):
    # Arrange: one side hustle and one main job, each with a shift
    hustle = insert_job(name="Sams Club", is_hustle=True)
    main = insert_job(name="Momentum", is_hustle=False)
    add_shift(db, hustle["id"])
    add_shift(db, main["id"])

    # Act
    response = client.get("/weekly-shifts", params=RANGE)

    # Assert
    assert response.status_code == 200
    assert {s["job_name"]: s["is_hustle"] for s in response.json()} == {
        "Sams Club": True,
        "Momentum": False,
    }


def test_weekly_shifts_job_color_is_null_when_the_job_has_none(client, db, insert_job):
    # Arrange
    job = insert_job(color=None)
    add_shift(db, job["id"])

    # Act
    response = client.get("/weekly-shifts", params=RANGE)

    # Assert
    assert response.json()[0]["job_color"] is None
