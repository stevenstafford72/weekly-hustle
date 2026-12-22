"""Integration tests for the /events endpoints against a real Postgres.

Data is arranged with SQL (insert_event / db), never through another endpoint.
"""

import pytest

RANGE = {"start": "2026-12-14", "end": "2026-12-20"}


@pytest.fixture
def full_event():
    """An event with EVERY field set to a non-default value."""
    return {
        "title": "Date night",
        "event_date": "2026-12-19",
        "start_time": "19:00:00",
        "planned_minutes": 180,
        "color": "#ff6b5b",
        "notes": "Dinner, then a movie",
    }


def count_events(db):
    return db.execute("SELECT count(*) AS n FROM events").fetchone()["n"]


# --- POST /events -------------------------------------------------------------


def test_create_event_returns_201_with_the_created_event(client, full_event):
    response = client.post("/events", json=full_event)

    assert response.status_code == 201
    assert response.json() == {"id": 1, **full_event}


def test_create_event_stores_it_in_the_database(client, db, full_event):
    response = client.post("/events", json=full_event)

    stored = db.execute("SELECT title, planned_minutes, color FROM events WHERE id = %s", (response.json()["id"],)).fetchone()
    assert stored == {"title": "Date night", "planned_minutes": 180, "color": "#ff6b5b"}


def test_create_event_trims_the_title(client):
    response = client.post(
        "/events",
        json={"title": "  Grocery run ", "event_date": "2026-12-15", "start_time": "10:00", "planned_minutes": 45},
    )

    assert response.json()["title"] == "Grocery run"


@pytest.mark.parametrize(
    "change",
    [{"title": "   "}, {"planned_minutes": 0}, {"event_date": "not-a-date"}, {"start_time": None}],
    ids=["blank title", "zero minutes", "bad date", "no start time"],
)
def test_create_invalid_event_returns_422_and_stores_nothing(client, db, full_event, change):
    response = client.post("/events", json={**full_event, **change})

    assert response.status_code == 422
    assert count_events(db) == 0


# --- GET /events --------------------------------------------------------------


def test_list_events_returns_empty_list_when_there_are_none(client):
    response = client.get("/events", params=RANGE)

    assert response.status_code == 200
    assert response.json() == []


def test_list_events_only_returns_events_inside_the_range(client, insert_event):
    insert_event(title="Before", event_date="2026-12-13")
    insert_event(title="First day", event_date="2026-12-14")
    insert_event(title="Last day", event_date="2026-12-20")
    insert_event(title="After", event_date="2026-12-21")

    response = client.get("/events", params=RANGE)

    assert [e["title"] for e in response.json()] == ["First day", "Last day"]


def test_list_events_orders_by_date_then_start_time(client, insert_event):
    insert_event(title="Wed late", event_date="2026-12-16", start_time="20:00")
    insert_event(title="Tue", event_date="2026-12-15", start_time="09:00")
    insert_event(title="Wed early", event_date="2026-12-16", start_time="08:00")

    response = client.get("/events", params=RANGE)

    assert [e["title"] for e in response.json()] == ["Tue", "Wed early", "Wed late"]


def test_list_events_requires_start_and_end(client):
    assert client.get("/events").status_code == 422


# --- PUT /events/{id} ---------------------------------------------------------


def test_update_event_returns_and_stores_the_changes(client, db, insert_event, full_event):
    event = insert_event()

    response = client.put(f"/events/{event['id']}", json=full_event)

    assert response.status_code == 200
    assert response.json() == {"id": event["id"], **full_event}
    stored = db.execute("SELECT title, event_date::text AS d FROM events WHERE id = %s", (event["id"],)).fetchone()
    assert stored == {"title": "Date night", "d": "2026-12-19"}


def test_update_event_leaves_other_events_unchanged(client, db, insert_event, full_event):
    target = insert_event(title="Target")
    other = insert_event(title="Other")

    client.put(f"/events/{target['id']}", json=full_event)

    assert db.execute("SELECT title FROM events WHERE id = %s", (other["id"],)).fetchone()["title"] == "Other"


def test_update_nonexistent_event_returns_404(client, full_event):
    assert client.put("/events/999", json=full_event).status_code == 404


# --- DELETE /events/{id} ------------------------------------------------------


def test_delete_event_returns_the_id_and_removes_the_row(client, db, insert_event):
    event = insert_event()

    response = client.delete(f"/events/{event['id']}")

    assert response.status_code == 200
    assert response.json() == {"deleted": event["id"]}
    assert count_events(db) == 0


def test_delete_nonexistent_event_returns_404(client):
    assert client.delete("/events/999").status_code == 404


# --- events never touch shifts ------------------------------------------------


def test_events_do_not_appear_in_weekly_shifts(client, insert_event):
    insert_event(event_date="2026-12-15")

    assert client.get("/weekly-shifts", params=RANGE).json() == []
