"""Integration tests for the /jobs endpoints against a real Postgres.

Each test exercises one endpoint and checks one behavior (Arrange / Act / Assert).
Data is arranged with SQL (insert_job / db), never through another endpoint.
"""

from datetime import date, time
from decimal import Decimal

import pytest

JOB_COLUMNS = "id, name, job_type, job_type_detail, pay_type, hourly_rate, salary_amount, gets_tips, color, notes, usual_start, usual_end, work_days, pay_frequency, last_payday, check_take_home, check_gross, tips_paid"


@pytest.fixture
def full_job():
    """A job with EVERY field set to a non-default value.

    If an endpoint silently drops a column, the default comes back instead and
    the comparison against this payload fails.
    """
    return {
        "name": "Night driving",
        "job_type": "other",
        "job_type_detail": "Night driving for a bakery",
        "pay_type": "per_gig",
        "hourly_rate": "18.50",
        "salary_amount": None,  # only a salary job has one
        "gets_tips": True,
        "color": "#ff8800",
        "notes": "Weekends only",
        "usual_start": "08:00:00",
        "usual_end": "16:00:00",
        "work_days": [0, 2, 4],
        "pay_frequency": "biweekly",
        "last_payday": "2026-12-17",
        "check_take_home": "1740.00",
        "check_gross": "2308.00",
        "tips_paid": "check",
    }


def as_db_values(job):
    """Convert an API payload to the values psycopg returns (rate as Decimal)."""
    return {
        **job,
        "hourly_rate": Decimal(job["hourly_rate"]),
        "usual_start": time.fromisoformat(job["usual_start"]),
        "usual_end": time.fromisoformat(job["usual_end"]),
        "last_payday": date.fromisoformat(job["last_payday"]),
        "check_take_home": Decimal(job["check_take_home"]),
        "check_gross": Decimal(job["check_gross"]),
    }


def fetch_job(db, job_id):
    return db.execute(f"SELECT {JOB_COLUMNS} FROM jobs WHERE id = %s", (job_id,)).fetchone()


def count_rows(db, table):
    return db.execute(f"SELECT count(*) AS n FROM {table}").fetchone()["n"]


# --- POST /jobs ---------------------------------------------------------------


def test_create_job_returns_201_with_the_created_job(client, full_job):
    # Arrange: full_job is a payload with every field set

    # Act
    response = client.post("/jobs", json=full_job)

    # Assert
    assert response.status_code == 201
    assert response.json() == {"id": 1, **full_job}


def test_create_job_stores_it_in_the_database(client, db, full_job):
    # Arrange: full_job is a payload with every field set

    # Act
    job_id = client.post("/jobs", json=full_job).json()["id"]

    # Assert
    assert fetch_job(db, job_id) == {"id": job_id, **as_db_values(full_job)}


def test_create_job_with_unknown_pay_type_returns_422(client, full_job):
    # Arrange
    full_job["pay_type"] = "weekly"

    # Act
    response = client.post("/jobs", json=full_job)

    # Assert
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "pay_type"]


def test_create_job_with_unknown_pay_type_stores_nothing(client, db, full_job):
    # Arrange
    full_job["pay_type"] = "weekly"

    # Act
    client.post("/jobs", json=full_job)

    # Assert
    assert count_rows(db, "jobs") == 0


def test_job_created_with_color_and_notes_returns_both_on_get(client):
    # Arrange
    payload = {"name": "Painting", "pay_type": "hourly", "color": "#4f7cf7", "notes": "Bring ladder"}

    # Act
    client.post("/jobs", json=payload)
    jobs = client.get("/jobs").json()

    # Assert
    assert jobs[0]["color"] == "#4f7cf7"
    assert jobs[0]["notes"] == "Bring ladder"


def test_create_job_without_the_new_fields_gets_defaults(client):
    # Arrange: only the required fields
    payload = {"name": "Odd jobs", "pay_type": "hourly"}

    # Act
    response = client.post("/jobs", json=payload)

    # Assert
    assert response.status_code == 201
    job = response.json()
    assert (job["color"], job["job_type"], job["gets_tips"], job["notes"]) == (None, "other", False, "")


# --- GET /jobs ----------------------------------------------------------------


def test_list_jobs_returns_empty_list_when_there_are_no_jobs(client):
    # Arrange: clean_tables emptied the DB, so this also proves the wipe works

    # Act
    response = client.get("/jobs")

    # Assert
    assert response.status_code == 200
    assert response.json() == []


def test_list_jobs_returns_all_jobs_in_id_order(client, insert_job):
    # Arrange
    first = insert_job(name="First")
    second = insert_job(name="Second")
    third = insert_job(name="Third")

    # Act
    response = client.get("/jobs")

    # Assert
    assert [job["id"] for job in response.json()] == [first["id"], second["id"], third["id"]]
    assert [job["name"] for job in response.json()] == ["First", "Second", "Third"]


def test_list_jobs_returns_every_stored_field(client, insert_job, full_job):
    # Arrange
    stored = insert_job(**as_db_values(full_job))

    # Act
    response = client.get("/jobs")

    # Assert
    assert response.json() == [{"id": stored["id"], **full_job}]


# --- PUT /jobs/{id} -----------------------------------------------------------


def test_update_job_returns_the_updated_job(client, insert_job, full_job):
    # Arrange: the stored job has defaults everywhere; full_job changes every field
    job = insert_job()

    # Act
    response = client.put(f"/jobs/{job['id']}", json=full_job)

    # Assert
    assert response.status_code == 200
    assert response.json() == {"id": job["id"], **full_job}


def test_update_job_stores_the_changes(client, db, insert_job, full_job):
    # Arrange
    job = insert_job()

    # Act
    client.put(f"/jobs/{job['id']}", json=full_job)

    # Assert
    assert fetch_job(db, job["id"]) == {"id": job["id"], **as_db_values(full_job)}


def test_update_job_leaves_other_jobs_unchanged(client, db, insert_job, full_job):
    # Arrange
    target = insert_job(name="Target")
    bystander = insert_job(name="Bystander")

    # Act
    client.put(f"/jobs/{target['id']}", json=full_job)

    # Assert
    assert fetch_job(db, bystander["id"]) == bystander


def test_update_nonexistent_job_returns_404(client):
    # Arrange
    missing_id = 999
    payload = {"name": "Ghost", "pay_type": "hourly"}

    # Act
    response = client.put(f"/jobs/{missing_id}", json=payload)

    # Assert
    assert response.status_code == 404
    assert response.json() == {"detail": "Job not found"}


# --- DELETE /jobs/{id} --------------------------------------------------------


def test_delete_job_returns_the_deleted_id(client, insert_job):
    # Arrange
    job = insert_job()

    # Act
    response = client.delete(f"/jobs/{job['id']}")

    # Assert
    assert response.status_code == 200
    assert response.json() == {"deleted": job["id"]}


def test_delete_job_removes_it_from_the_database(client, db, insert_job):
    # Arrange
    job = insert_job()

    # Act
    client.delete(f"/jobs/{job['id']}")

    # Assert
    assert fetch_job(db, job["id"]) is None


def test_delete_nonexistent_job_returns_404(client):
    # Arrange
    missing_id = 999

    # Act
    response = client.delete(f"/jobs/{missing_id}")

    # Assert
    assert response.status_code == 404
    assert response.json() == {"detail": "Job not found"}


def test_delete_job_also_deletes_its_shifts(client, db, insert_job):
    # Arrange: the frontend relies on ON DELETE CASCADE from schema.sql
    job = insert_job()
    db.execute(
        "INSERT INTO shifts (job_id, shift_date, planned_minutes) VALUES (%s, %s, %s)",
        (job["id"], "2026-12-14", 60),
    )

    # Act
    client.delete(f"/jobs/{job['id']}")

    # Assert
    assert count_rows(db, "shifts") == 0


# --- usual hours --------------------------------------------------------------


def test_create_job_without_usual_hours_stores_none(client):
    response = client.post("/jobs", json={"name": "Momentum", "pay_type": "salary"})

    assert response.status_code == 201
    assert response.json()["usual_start"] is None
    assert response.json()["usual_end"] is None


def test_update_job_that_leaves_out_usual_hours_clears_them(client, db, insert_job):
    # PUT overwrites the whole job, so the form must send the hours every time
    job = insert_job(usual_start=time(8), usual_end=time(16))

    client.put(f"/jobs/{job['id']}", json={"name": "Momentum", "pay_type": "salary"})

    assert fetch_job(db, job["id"])["usual_start"] is None


def test_update_job_with_only_a_new_name_keeps_usual_hours_when_they_are_sent_back(client, db, insert_job):
    job = insert_job(name="Momentum", pay_type="salary", usual_start=time(8), usual_end=time(16))

    response = client.put(
        f"/jobs/{job['id']}",
        json={"name": "Momentum Inc", "pay_type": "salary", "usual_start": "08:00:00", "usual_end": "16:00:00"},
    )

    assert response.status_code == 200
    stored = fetch_job(db, job["id"])
    assert (stored["name"], stored["usual_start"], stored["usual_end"]) == ("Momentum Inc", time(8), time(16))


@pytest.mark.parametrize(
    "hours",
    [{"usual_start": "08:00"}, {"usual_end": "16:00"}, {"usual_start": "08:00", "usual_end": "08:00"}],
    ids=["start only", "end only", "equal"],
)
def test_create_job_with_invalid_usual_hours_returns_422_and_stores_nothing(client, db, hours):
    response = client.post("/jobs", json={"name": "Momentum", "pay_type": "salary", **hours})

    assert response.status_code == 422
    assert count_rows(db, "jobs") == 0


# --- salary amount and job_type_detail -------------------------------------------


def test_a_salary_job_saves_its_yearly_amount_in_its_own_column(client, db):
    body = {"name": "Momentum", "pay_type": "salary", "salary_amount": "60000"}

    response = client.post("/jobs", json=body)

    assert response.status_code == 201
    assert response.json()["salary_amount"] == "60000.00"
    assert response.json()["hourly_rate"] is None
    stored = fetch_job(db, response.json()["id"])
    assert (stored["salary_amount"], stored["hourly_rate"]) == (Decimal("60000.00"), None)


def test_what_other_work_is_comes_back(client):
    body = {"name": "Odd jobs", "pay_type": "hourly", "job_type": "other", "job_type_detail": "Dog walking"}

    created = client.post("/jobs", json=body).json()
    listed = client.get("/jobs").json()

    assert created["job_type_detail"] == "Dog walking"
    assert listed[0]["job_type_detail"] == "Dog walking"


def test_changing_a_job_from_salary_to_hourly_clears_the_salary(client, db):
    job_id = client.post("/jobs", json={"name": "X", "pay_type": "salary", "salary_amount": "50000"}).json()["id"]

    client.put(f"/jobs/{job_id}", json={"name": "X", "pay_type": "hourly", "hourly_rate": "25", "salary_amount": "50000"})

    stored = fetch_job(db, job_id)
    assert (stored["salary_amount"], stored["hourly_rate"]) == (None, Decimal("25.00"))
