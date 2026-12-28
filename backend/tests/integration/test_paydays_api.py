"""Integration tests for PUT and DELETE /paydays/{job_id}/{pay_date}."""

from datetime import date
from decimal import Decimal

import pytest

from auth_stub import USER_B


@pytest.fixture
def job(insert_job):
    # biweekly from Dec 17: Dec 31, Jan 14, ... are paydays
    return insert_job(name="Momentum", pay_frequency="biweekly", last_payday=date(2026, 12, 17))


def stored(db, job_id):
    return db.execute("SELECT pay_date, take_home, gross FROM paydays WHERE job_id = %s ORDER BY pay_date",
                      (job_id,)).fetchall()


def test_save_a_payday_stores_what_was_entered(client, db, job):
    response = client.put(f"/paydays/{job['id']}/2026-12-31", json={"take_home": "1740.50", "gross": "2308"})

    assert response.status_code == 200
    assert stored(db, job["id"]) == [{"pay_date": date(2026, 12, 31), "take_home": Decimal("1740.50"), "gross": Decimal("2308.00")}]


def test_saving_again_replaces_it(client, db, job):
    client.put(f"/paydays/{job['id']}/2026-12-31", json={"take_home": "1740", "gross": "2308"})

    client.put(f"/paydays/{job['id']}/2026-12-31", json={"take_home": "1800"})

    assert stored(db, job["id"]) == [{"pay_date": date(2026, 12, 31), "take_home": Decimal("1800.00"), "gross": None}]


def test_a_date_that_is_not_a_payday_is_422(client, db, job):
    response = client.put(f"/paydays/{job['id']}/2026-12-30", json={"take_home": "100"})

    assert response.status_code == 422
    assert stored(db, job["id"]) == []


def test_a_job_with_no_pay_schedule_has_no_paydays(client, insert_job):
    plain = insert_job()

    assert client.put(f"/paydays/{plain['id']}/2026-12-31", json={"take_home": "100"}).status_code == 422


def test_a_negative_amount_is_422(client, job):
    assert client.put(f"/paydays/{job['id']}/2026-12-31", json={"take_home": "-1"}).status_code == 422


def test_clear_a_payday(client, db, job):
    client.put(f"/paydays/{job['id']}/2026-12-31", json={"take_home": "1740"})

    response = client.delete(f"/paydays/{job['id']}/2026-12-31")
    assert (response.status_code, response.json()) == (200, {"deleted": "2026-12-31"})
    assert stored(db, job["id"]) == []
    assert client.delete(f"/paydays/{job['id']}/2026-12-31").status_code == 200  # nothing left: still fine


def test_someone_elses_job_is_404(client, db, signed_in, job):
    signed_in["user"] = USER_B

    assert client.put(f"/paydays/{job['id']}/2026-12-31", json={"take_home": "100"}).status_code == 404
    assert client.delete(f"/paydays/{job['id']}/2026-12-31").status_code == 404
    assert stored(db, job["id"]) == []


def test_deleting_the_job_removes_its_entered_paydays(client, db, job):
    client.put(f"/paydays/{job['id']}/2026-12-31", json={"take_home": "1740"})

    client.delete(f"/jobs/{job['id']}")

    assert db.execute("SELECT count(*) AS n FROM paydays").fetchone()["n"] == 0
