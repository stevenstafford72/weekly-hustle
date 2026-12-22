"""Unit tests for the ShiftCreate / Shift Pydantic models.

These test the rules *we* declared on the models (required fields, Literal
choices, gt/ge bounds, date/time parsing, the start/end time pairing), not
Pydantic's own behavior. Each test follows Arrange / Act / Assert and checks
one behavior.
"""

from datetime import date, time
from decimal import Decimal
from typing import get_args

import pytest
from pydantic import ValidationError

from main import SHIFT_UPDATE_COLUMNS, Shift, ShiftCreate, ShiftUpdate


def test_shift_create_accepts_minimal_valid_payload(shift_payload):
    # Arrange: shift_payload holds only the required fields

    # Act
    shift = ShiftCreate(**shift_payload)

    # Assert
    assert shift.job_id == 1
    assert shift.planned_minutes == 60


@pytest.mark.parametrize(
    ("field", "expected"),
    [
        ("status", "planned"),
        ("tips", Decimal("0")),
        ("start_time", None),
        ("end_time", None),
        ("actual_minutes", None),
        ("pay_amount", None),
    ],
    ids=lambda value: str(value),
)
def test_shift_create_applies_default(shift_payload, field, expected):
    # Arrange: field is absent from shift_payload

    # Act
    shift = ShiftCreate(**shift_payload)

    # Assert
    assert getattr(shift, field) == expected


@pytest.mark.parametrize("field", ["job_id", "shift_date", "planned_minutes"])
def test_shift_create_rejects_missing_required_field(shift_payload, field):
    # Arrange
    del shift_payload[field]

    # Act
    with pytest.raises(ValidationError) as exc_info:
        ShiftCreate(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == (field,)
    assert error["type"] == "missing"


@pytest.mark.parametrize("minutes", [0, -1])
def test_shift_create_rejects_non_positive_planned_minutes(shift_payload, minutes):
    # Arrange: gt=0 means 0 itself is not allowed
    shift_payload["planned_minutes"] = minutes

    # Act
    with pytest.raises(ValidationError) as exc_info:
        ShiftCreate(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("planned_minutes",)
    assert error["type"] == "greater_than"


def test_shift_create_accepts_one_planned_minute(shift_payload):
    # Arrange: the smallest value above the gt=0 boundary
    shift_payload["planned_minutes"] = 1

    # Act
    shift = ShiftCreate(**shift_payload)

    # Assert
    assert shift.planned_minutes == 1


def test_shift_create_accepts_zero_actual_minutes(shift_payload):
    # Arrange: ge=0 means 0 is allowed (e.g. a no-show)
    shift_payload["actual_minutes"] = 0

    # Act
    shift = ShiftCreate(**shift_payload)

    # Assert
    assert shift.actual_minutes == 0


def test_shift_create_rejects_negative_actual_minutes(shift_payload):
    # Arrange
    shift_payload["actual_minutes"] = -1

    # Act
    with pytest.raises(ValidationError) as exc_info:
        ShiftCreate(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("actual_minutes",)
    assert error["type"] == "greater_than_equal"


def test_shift_create_accepts_zero_pay_amount(shift_payload):
    # Arrange
    shift_payload["pay_amount"] = "0"

    # Act
    shift = ShiftCreate(**shift_payload)

    # Assert
    assert shift.pay_amount == Decimal("0")


def test_shift_create_rejects_negative_pay_amount(shift_payload):
    # Arrange
    shift_payload["pay_amount"] = "-0.01"

    # Act
    with pytest.raises(ValidationError) as exc_info:
        ShiftCreate(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("pay_amount",)
    assert error["type"] == "greater_than_equal"


def test_shift_create_rejects_negative_tips(shift_payload):
    # Arrange
    shift_payload["tips"] = "-0.01"

    # Act
    with pytest.raises(ValidationError) as exc_info:
        ShiftCreate(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("tips",)
    assert error["type"] == "greater_than_equal"


@pytest.mark.parametrize("status", ["planned", "completed", "cancelled"])
def test_shift_create_accepts_allowed_status(shift_payload, status):
    # Arrange
    shift_payload["status"] = status

    # Act
    shift = ShiftCreate(**shift_payload)

    # Assert
    assert shift.status == status


def test_shift_create_rejects_unknown_status(shift_payload):
    # Arrange
    shift_payload["status"] = "done"

    # Act
    with pytest.raises(ValidationError) as exc_info:
        ShiftCreate(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("status",)
    assert error["type"] == "literal_error"


def test_shift_create_parses_iso_date_string(shift_payload):
    # Arrange: the frontend sends dates as "YYYY-MM-DD" strings
    shift_payload["shift_date"] = "2026-12-14"

    # Act
    shift = ShiftCreate(**shift_payload)

    # Assert
    assert shift.shift_date == date(2026, 12, 14)


def test_shift_create_rejects_impossible_date(shift_payload):
    # Arrange: well-formed, but February has no 30th
    shift_payload["shift_date"] = "2026-02-30"

    # Act
    with pytest.raises(ValidationError) as exc_info:
        ShiftCreate(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("shift_date",)
    assert error["type"] == "date_from_datetime_parsing"


def test_shift_create_parses_time_strings(shift_payload):
    # Arrange
    shift_payload["start_time"] = "09:00"
    shift_payload["end_time"] = "17:30"

    # Act
    shift = ShiftCreate(**shift_payload)

    # Assert
    assert (shift.start_time, shift.end_time) == (time(9, 0), time(17, 30))


def test_shift_requires_id(shift_payload):
    # Arrange: Shift is the response model; it must always carry the DB id

    # Act
    with pytest.raises(ValidationError) as exc_info:
        Shift(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("id",)
    assert error["type"] == "missing"


def test_shift_status_choices_match_schema_check(schema_check_choices):
    # Arrange
    sql_choices = schema_check_choices("status")

    # Act
    model_choices = set(get_args(ShiftCreate.model_fields["status"].annotation))

    # Assert
    assert model_choices == sql_choices


def test_shift_create_rejects_start_time_without_end_time(shift_payload):
    # Arrange: schema.sql requires start_time and end_time to be both set or both NULL
    shift_payload["start_time"] = "09:00"

    # Act
    with pytest.raises(ValidationError) as exc_info:
        ShiftCreate(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["type"] == "value_error"
    assert "start_time and end_time" in error["msg"]


def test_shift_create_rejects_end_time_without_start_time(shift_payload):
    # Arrange
    shift_payload["end_time"] = "17:00"

    # Act
    with pytest.raises(ValidationError) as exc_info:
        ShiftCreate(**shift_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["type"] == "value_error"
    assert "start_time and end_time" in error["msg"]


def test_shift_create_accepts_start_and_end_time_together(shift_payload):
    # Arrange
    shift_payload["start_time"] = "09:00"
    shift_payload["end_time"] = "17:00"

    # Act
    shift = ShiftCreate(**shift_payload)

    # Assert
    assert shift.start_time is not None
    assert shift.end_time is not None


# --- ShiftUpdate (PATCH /shifts/{id}) ---------------------------------------------


def test_shift_update_only_reports_the_fields_that_were_sent():
    # Arrange / Act
    change = ShiftUpdate(start_time="09:00", end_time="13:00", planned_minutes=240)

    # Assert: exclude_unset is what the endpoint turns into SQL, so nothing else is touched
    assert change.model_dump(exclude_unset=True) == {
        "start_time": time(9, 0),
        "end_time": time(13, 0),
        "planned_minutes": 240,
    }


def test_shift_update_rejects_an_empty_change():
    with pytest.raises(ValidationError) as exc_info:
        ShiftUpdate()

    assert "at least one field" in exc_info.value.errors()[0]["msg"]


@pytest.mark.parametrize(
    ("field", "value", "error_type"),
    [
        ("planned_minutes", 0, "greater_than"),
        ("actual_minutes", -1, "greater_than_equal"),
        ("pay_amount", "-0.01", "greater_than_equal"),
        ("tips", "-0.01", "greater_than_equal"),
        ("status", "done", "literal_error"),
    ],
)
def test_shift_update_keeps_the_create_constraints(field, value, error_type):
    with pytest.raises(ValidationError) as exc_info:
        ShiftUpdate(**{field: value})

    error = exc_info.value.errors()[0]
    assert (error["loc"], error["type"]) == ((field,), error_type)


@pytest.mark.parametrize("field", ["shift_date", "planned_minutes", "tips", "status"])
def test_shift_update_cannot_clear_a_required_column(field):
    # Arrange: these four are NOT NULL in schema.sql
    with pytest.raises(ValidationError) as exc_info:
        ShiftUpdate(**{field: None})

    assert f"{field} cannot be empty" in exc_info.value.errors()[0]["msg"]


@pytest.mark.parametrize("field", ["actual_minutes", "pay_amount"])
def test_shift_update_can_clear_an_optional_column(field):
    assert ShiftUpdate(**{field: None}).model_dump(exclude_unset=True) == {field: None}


@pytest.mark.parametrize("only", [{"start_time": "09:00"}, {"end_time": "17:00"}])
def test_shift_update_rejects_only_one_of_start_and_end_time(only):
    with pytest.raises(ValidationError) as exc_info:
        ShiftUpdate(**only)

    assert "start_time and end_time" in exc_info.value.errors()[0]["msg"]


def test_shift_update_rejects_one_time_set_and_the_other_cleared():
    with pytest.raises(ValidationError):
        ShiftUpdate(start_time="09:00", end_time=None)


def test_shift_update_can_clear_both_times_together():
    change = ShiftUpdate(start_time=None, end_time=None)

    assert change.model_dump(exclude_unset=True) == {"start_time": None, "end_time": None}


def test_shift_update_ignores_job_id_so_a_shift_never_changes_owner():
    # Arrange: job_id is not a ShiftUpdate field; an extra key is dropped, not stored
    change = ShiftUpdate(planned_minutes=60, job_id=99)

    assert "job_id" not in change.model_dump(exclude_unset=True)


def test_shift_update_fields_are_all_in_the_allowed_columns():
    assert set(ShiftUpdate.model_fields) == set(SHIFT_UPDATE_COLUMNS)
