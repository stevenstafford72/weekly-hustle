"""Every endpoint needs a sign-in, and a user only ever sees their own data.

Another user's row is a 404 (not a 403), so ids cannot be probed.
"""

import pytest

from auth_stub import USER_B

ALL_ENDPOINTS = [
    ("get", "/db-check", None),
    ("get", "/jobs", None),
    ("post", "/jobs", {"name": "X", "pay_type": "hourly"}),
    ("put", "/jobs/1", {"name": "X", "pay_type": "hourly"}),
    ("delete", "/jobs/1", None),
    ("get", "/jobs/1/last-shift?before=2026-12-18", None),
    ("get", "/shifts", None),
    ("post", "/shifts", {"job_id": 1, "shift_date": "2026-12-18", "planned_minutes": 60}),
    ("patch", "/shifts/1", {"planned_minutes": 60}),
    ("delete", "/shifts/1", None),
    ("post", "/schedule/fill", None),
    ("get", "/weekly-summary?start=2026-12-14&end=2026-12-20", None),
    ("put", "/paydays/1/2026-12-31", {"take_home": 100}),
    ("delete", "/paydays/1/2026-12-31", None),
    ("get", "/weekly-shifts?start=2026-12-14&end=2026-12-20", None),
    ("get", "/events?start=2026-12-14&end=2026-12-20", None),
    ("post", "/events", {"title": "X", "event_date": "2026-12-15", "start_time": "18:00", "planned_minutes": 60}),
    ("put", "/events/1", {"title": "X", "event_date": "2026-12-15", "start_time": "18:00", "planned_minutes": 60}),
    ("delete", "/events/1", None),
]


@pytest.mark.parametrize("method,path,body", ALL_ENDPOINTS, ids=[f"{m} {p.split('?')[0]}" for m, p, _ in ALL_ENDPOINTS])
def test_every_endpoint_without_a_token_is_401(anonymous_client, method, path, body):
    response = getattr(anonymous_client, method)(path, **({"json": body} if body else {}))

    assert response.status_code == 401


def test_the_root_page_stays_open(anonymous_client):
    assert anonymous_client.get("/").status_code == 200


# --- jobs -----------------------------------------------------------------------


def test_created_jobs_belong_to_the_signed_in_user(client, db, user_a):
    job_id = client.post("/jobs", json={"name": "Valet", "pay_type": "hourly"}).json()["id"]

    assert db.execute("SELECT user_id FROM jobs WHERE id = %s", (job_id,)).fetchone()["user_id"] == user_a


def test_a_user_lists_only_their_own_jobs(client, signed_in, insert_job):
    insert_job(name="Mine")
    insert_job(name="Theirs", user_id=USER_B)

    assert [j["name"] for j in client.get("/jobs").json()] == ["Mine"]
    signed_in["user"] = USER_B
    assert [j["name"] for j in client.get("/jobs").json()] == ["Theirs"]


def test_a_user_cannot_edit_or_delete_another_users_job(client, signed_in, db, insert_job):
    job = insert_job(name="Mine")
    signed_in["user"] = USER_B

    put = client.put(f"/jobs/{job['id']}", json={"name": "Hacked", "pay_type": "hourly"})
    delete = client.delete(f"/jobs/{job['id']}")

    assert (put.status_code, delete.status_code) == (404, 404)
    assert db.execute("SELECT name FROM jobs WHERE id = %s", (job["id"],)).fetchone() == {"name": "Mine"}


def test_last_shift_of_another_users_job_is_a_404(client, signed_in, insert_job):
    job = insert_job()
    signed_in["user"] = USER_B

    assert client.get(f"/jobs/{job['id']}/last-shift", params={"before": "2026-12-18"}).status_code == 404


# --- shifts ---------------------------------------------------------------------


def make_shift(db, job_id):
    return db.execute(
        "INSERT INTO shifts (job_id, shift_date, planned_minutes) VALUES (%s, '2026-12-15', 60) RETURNING id",
        (job_id,),
    ).fetchone()["id"]


def test_a_user_cannot_put_a_shift_on_another_users_job(client, signed_in, db, insert_job):
    job = insert_job()
    signed_in["user"] = USER_B

    response = client.post("/shifts", json={"job_id": job["id"], "shift_date": "2026-12-18", "planned_minutes": 60})

    assert response.status_code == 404
    assert db.execute("SELECT count(*) AS n FROM shifts").fetchone()["n"] == 0


def test_a_user_only_sees_shifts_of_their_own_jobs(client, signed_in, db, insert_job):
    mine = make_shift(db, insert_job(name="Mine")["id"])
    theirs = make_shift(db, insert_job(name="Theirs", user_id=USER_B)["id"])

    assert [s["id"] for s in client.get("/shifts").json()] == [mine]
    week = client.get("/weekly-shifts", params={"start": "2026-12-14", "end": "2026-12-20"}).json()
    assert [s["id"] for s in week] == [mine]
    signed_in["user"] = USER_B
    assert [s["id"] for s in client.get("/shifts").json()] == [theirs]


def test_a_user_cannot_change_another_users_shift(client, signed_in, db, insert_job):
    shift = make_shift(db, insert_job()["id"])
    signed_in["user"] = USER_B

    response = client.patch(f"/shifts/{shift}", json={"planned_minutes": 999})

    assert response.status_code == 404
    assert db.execute("SELECT planned_minutes FROM shifts WHERE id = %s", (shift,)).fetchone() == {"planned_minutes": 60}


def test_a_user_can_change_their_own_shift(client, db, insert_job):
    shift = make_shift(db, insert_job()["id"])

    assert client.patch(f"/shifts/{shift}", json={"planned_minutes": 90}).status_code == 200
    assert db.execute("SELECT planned_minutes FROM shifts WHERE id = %s", (shift,)).fetchone() == {"planned_minutes": 90}


def test_a_user_cannot_delete_another_users_shift(client, signed_in, db, insert_job):
    shift = make_shift(db, insert_job()["id"])
    signed_in["user"] = USER_B

    assert client.delete(f"/shifts/{shift}").status_code == 404
    assert db.execute("SELECT count(*) AS n FROM shifts").fetchone()["n"] == 1


# --- events ---------------------------------------------------------------------


def test_created_events_belong_to_the_signed_in_user(client, db, user_a):
    body = {"title": "Study", "event_date": "2026-12-15", "start_time": "18:00", "planned_minutes": 60}
    event_id = client.post("/events", json=body).json()["id"]

    assert db.execute("SELECT user_id FROM events WHERE id = %s", (event_id,)).fetchone()["user_id"] == user_a


def test_a_user_lists_only_their_own_events(client, signed_in, insert_event):
    insert_event(title="Mine")
    insert_event(title="Theirs", user_id=USER_B)
    window = {"start": "2026-12-14", "end": "2026-12-20"}

    assert [e["title"] for e in client.get("/events", params=window).json()] == ["Mine"]
    signed_in["user"] = USER_B
    assert [e["title"] for e in client.get("/events", params=window).json()] == ["Theirs"]


def test_a_user_cannot_edit_or_delete_another_users_event(client, signed_in, db, insert_event):
    event = insert_event(title="Mine")
    signed_in["user"] = USER_B
    body = {"title": "Hacked", "event_date": "2026-12-15", "start_time": "18:00", "planned_minutes": 60}

    put = client.put(f"/events/{event['id']}", json=body)
    delete = client.delete(f"/events/{event['id']}")

    assert (put.status_code, delete.status_code) == (404, 404)
    assert db.execute("SELECT title FROM events WHERE id = %s", (event["id"],)).fetchone() == {"title": "Mine"}
