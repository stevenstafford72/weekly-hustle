"""Unit tests for the JobCreate / Job Pydantic models.

These test the rules *we* declared on the models (required fields, Literal
choices, ge=0, Decimal, defaults), not Pydantic's own behavior.
Each test follows Arrange / Act / Assert and checks one behavior.
"""

from datetime import time
from decimal import Decimal
from typing import get_args

import pytest
from pydantic import ValidationError

from main import Job, JobCreate


def test_job_create_accepts_minimal_valid_payload(job_payload):
    # Arrange: job_payload holds only the required fields

    # Act
    job = JobCreate(**job_payload)

    # Assert
    assert job.name == "Dog walking"
    assert job.pay_type == "hourly"


@pytest.mark.parametrize(
    ("field", "expected"),
    [
        ("job_type", "other"),
        ("gets_tips", False),
        ("color", None),
        ("notes", ""),
        ("usual_start", None),
        ("usual_end", None),
        ("hourly_rate", None),
    ],
)
def test_job_create_applies_default(job_payload, field, expected):
    # Arrange: field is absent from job_payload

    # Act
    job = JobCreate(**job_payload)

    # Assert
    assert getattr(job, field) == expected


@pytest.mark.parametrize("field", ["name", "pay_type"])
def test_job_create_rejects_missing_required_field(job_payload, field):
    # Arrange
    del job_payload[field]

    # Act
    with pytest.raises(ValidationError) as exc_info:
        JobCreate(**job_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == (field,)
    assert error["type"] == "missing"


@pytest.mark.parametrize("pay_type", ["salary", "hourly", "per_gig"])
def test_job_create_accepts_allowed_pay_type(job_payload, pay_type):
    # Arrange
    job_payload["pay_type"] = pay_type

    # Act
    job = JobCreate(**job_payload)

    # Assert
    assert job.pay_type == pay_type


def test_job_create_rejects_unknown_pay_type(job_payload):
    # Arrange
    job_payload["pay_type"] = "weekly"

    # Act
    with pytest.raises(ValidationError) as exc_info:
        JobCreate(**job_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("pay_type",)
    assert error["type"] == "literal_error"


def test_job_create_accepts_zero_hourly_rate(job_payload):
    # Arrange: 0 is the boundary of ge=0, so it must be allowed
    job_payload["hourly_rate"] = "0"

    # Act
    job = JobCreate(**job_payload)

    # Assert
    assert job.hourly_rate == Decimal("0")


def test_job_create_rejects_negative_hourly_rate(job_payload):
    # Arrange: the smallest step below the boundary
    job_payload["hourly_rate"] = "-0.01"

    # Act
    with pytest.raises(ValidationError) as exc_info:
        JobCreate(**job_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("hourly_rate",)
    assert error["type"] == "greater_than_equal"


def test_job_create_parses_hourly_rate_as_exact_decimal(job_payload):
    # Arrange: money must stay exact; a float would store 15.1 as 15.0999...
    job_payload["hourly_rate"] = "15.10"

    # Act
    job = JobCreate(**job_payload)

    # Assert
    assert isinstance(job.hourly_rate, Decimal)
    assert job.hourly_rate == Decimal("15.10")


def test_job_requires_id(job_payload):
    # Arrange: Job is the response model; it must always carry the DB id

    # Act
    with pytest.raises(ValidationError) as exc_info:
        Job(**job_payload)

    # Assert
    error = exc_info.value.errors()[0]
    assert error["loc"] == ("id",)
    assert error["type"] == "missing"


def test_job_pay_type_choices_match_schema_check(schema_check_choices):
    # Arrange
    sql_choices = schema_check_choices("pay_type")

    # Act
    model_choices = set(get_args(JobCreate.model_fields["pay_type"].annotation))

    # Assert
    assert model_choices == sql_choices


def test_job_create_accepts_usual_hours_set_together(job_payload):
    job_payload.update(usual_start="08:00", usual_end="16:00")

    job = JobCreate(**job_payload)

    assert (job.usual_start, job.usual_end) == (time(8), time(16))


def test_job_create_accepts_overnight_usual_hours(job_payload):
    job_payload.update(usual_start="22:00", usual_end="06:00")

    assert JobCreate(**job_payload).usual_end == time(6)


@pytest.mark.parametrize("field", ["usual_start", "usual_end"])
def test_job_create_rejects_only_one_usual_time(job_payload, field):
    job_payload[field] = "08:00"

    with pytest.raises(ValidationError) as exc_info:
        JobCreate(**job_payload)

    assert "both be set or both be empty" in str(exc_info.value)


def test_job_create_rejects_equal_usual_times(job_payload):
    job_payload.update(usual_start="08:00", usual_end="08:00")

    with pytest.raises(ValidationError) as exc_info:
        JobCreate(**job_payload)

    assert "must be different" in str(exc_info.value)


# --- salary amount and "what is Other" ------------------------------------------


def test_salary_job_keeps_its_yearly_amount_and_drops_an_hourly_rate(job_payload):
    job = JobCreate(**{**job_payload, "pay_type": "salary", "salary_amount": "60000", "hourly_rate": "30"})

    assert job.salary_amount == Decimal("60000")
    assert job.hourly_rate is None


@pytest.mark.parametrize("pay_type", ["hourly", "per_gig"])
def test_other_pay_types_keep_their_rate_and_drop_a_salary_amount(job_payload, pay_type):
    job = JobCreate(**{**job_payload, "pay_type": pay_type, "hourly_rate": "18", "salary_amount": "60000"})

    assert job.hourly_rate == Decimal("18")
    assert job.salary_amount is None


def test_salary_amount_cannot_be_negative(job_payload):
    with pytest.raises(ValidationError) as exc_info:
        JobCreate(**{**job_payload, "pay_type": "salary", "salary_amount": "-1"})

    assert exc_info.value.errors()[0]["loc"] == ("salary_amount",)


def test_job_type_detail_is_trimmed_and_blank_means_none(job_payload):
    assert JobCreate(**{**job_payload, "job_type_detail": "  Dog walking  "}).job_type_detail == "Dog walking"
    assert JobCreate(**{**job_payload, "job_type_detail": "   "}).job_type_detail is None
    assert JobCreate(**job_payload).job_type_detail is None


def test_job_type_detail_has_a_length_limit(job_payload):
    with pytest.raises(ValidationError):
        JobCreate(**{**job_payload, "job_type_detail": "x" * 61})


def test_work_days_default_empty_and_are_sorted_without_duplicates(job_payload):
    assert JobCreate(**job_payload).work_days == []

    job_payload.update(work_days=[4, 0, 4, 2], usual_start="08:00", usual_end="16:00")

    assert JobCreate(**job_payload).work_days == [0, 2, 4]


@pytest.mark.parametrize("bad", [[7], [-1]])
def test_work_days_must_be_monday_to_sunday(job_payload, bad):
    job_payload.update(work_days=bad, usual_start="08:00", usual_end="16:00")

    with pytest.raises(ValidationError):
        JobCreate(**job_payload)


def test_work_days_need_usual_hours(job_payload):
    job_payload["work_days"] = [0]

    with pytest.raises(ValidationError):
        JobCreate(**job_payload)


def test_a_pay_schedule_needs_a_last_payday_and_the_amounts_follow_it(job_payload):
    job_payload.update(pay_frequency="biweekly", last_payday="2026-12-17", check_take_home="1740", check_gross="2308")
    job = JobCreate(**job_payload)

    assert (job.pay_frequency, str(job.last_payday), job.check_take_home) == ("biweekly", "2026-12-17", Decimal("1740"))

    del job_payload["last_payday"]
    with pytest.raises(ValidationError):
        JobCreate(**job_payload)


def test_paid_out_each_shift_has_no_last_payday(job_payload):
    job_payload.update(pay_frequency="per_shift")
    assert JobCreate(**job_payload).pay_frequency == "per_shift"

    job_payload["last_payday"] = "2026-12-17"
    with pytest.raises(ValidationError):
        JobCreate(**job_payload)


def test_take_home_amounts_are_dropped_without_a_last_payday(job_payload):
    job_payload.update(pay_frequency="per_shift", check_take_home="100", check_gross="120")

    job = JobCreate(**job_payload)

    assert job.check_take_home is None and job.check_gross is None


def test_pay_frequency_must_be_a_known_one(job_payload):
    job_payload.update(pay_frequency="daily", last_payday="2026-12-17")

    with pytest.raises(ValidationError):
        JobCreate(**job_payload)


def test_tips_paid_and_gets_tips_stay_in_step(job_payload):
    assert (JobCreate(**job_payload).tips_paid, JobCreate(**job_payload).gets_tips) == ("none", False)

    job_payload["tips_paid"] = "check"
    assert JobCreate(**job_payload).gets_tips is True

    # an older client that only knows gets_tips means cash tips
    legacy = {k: v for k, v in job_payload.items() if k != "tips_paid"} | {"gets_tips": True}
    assert JobCreate(**legacy).tips_paid == "cash"
