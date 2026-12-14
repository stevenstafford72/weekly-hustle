"""Unit tests for the JobCreate / Job Pydantic models.

These test the rules *we* declared on the models (required fields, Literal
choices, ge=0, Decimal, defaults), not Pydantic's own behavior.
Each test follows Arrange / Act / Assert and checks one behavior.
"""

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
        ("is_hustle", True),
        ("job_type", "other"),
        ("gets_tips", False),
        ("color", None),
        ("notes", ""),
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
