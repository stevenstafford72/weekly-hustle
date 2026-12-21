"""Unit tests for the EventCreate / Event Pydantic models.

These test the rules *we* declared (required fields, title length and
trimming, planned_minutes > 0, defaults), mirroring the CHECKs in schema.sql.
"""

from datetime import date, time

import pytest
from pydantic import ValidationError

from main import Event, EventCreate


def test_event_create_accepts_minimal_valid_payload(event_payload):
    # Act
    event = EventCreate(**event_payload)

    # Assert
    assert event.title == "Study session"
    assert event.event_date == date(2026, 12, 15)
    assert event.start_time == time(18, 0)
    assert event.planned_minutes == 120


@pytest.mark.parametrize(("field", "expected"), [("color", None), ("notes", "")])
def test_event_create_applies_default(event_payload, field, expected):
    assert getattr(EventCreate(**event_payload), field) == expected


@pytest.mark.parametrize("field", ["title", "event_date", "start_time", "planned_minutes"])
def test_event_create_rejects_missing_required_field(event_payload, field):
    # Arrange
    del event_payload[field]

    # Act
    with pytest.raises(ValidationError) as exc_info:
        EventCreate(**event_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == (field,)
    assert error["type"] == "missing"


def test_event_create_trims_the_title(event_payload):
    event_payload["title"] = "  Grocery run  "
    assert EventCreate(**event_payload).title == "Grocery run"


@pytest.mark.parametrize("title", ["", "   "])
def test_event_create_rejects_a_blank_title(event_payload, title):
    event_payload["title"] = title
    with pytest.raises(ValidationError):
        EventCreate(**event_payload)


def test_event_create_accepts_an_80_character_title_and_rejects_81(event_payload):
    event_payload["title"] = "a" * 80
    assert len(EventCreate(**event_payload).title) == 80

    event_payload["title"] = "a" * 81
    with pytest.raises(ValidationError):
        EventCreate(**event_payload)


@pytest.mark.parametrize("minutes", [0, -30])
def test_event_create_rejects_non_positive_planned_minutes(event_payload, minutes):
    event_payload["planned_minutes"] = minutes
    with pytest.raises(ValidationError):
        EventCreate(**event_payload)


def test_event_create_accepts_one_planned_minute(event_payload):
    event_payload["planned_minutes"] = 1
    assert EventCreate(**event_payload).planned_minutes == 1


def test_event_create_rejects_an_impossible_date(event_payload):
    event_payload["event_date"] = "2026-02-30"
    with pytest.raises(ValidationError):
        EventCreate(**event_payload)


def test_event_requires_id(event_payload):
    with pytest.raises(ValidationError) as exc_info:
        Event(**event_payload)
    assert exc_info.value.errors()[0]["loc"] == ("id",)
