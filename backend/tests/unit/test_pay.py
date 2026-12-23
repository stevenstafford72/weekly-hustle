from datetime import date
from decimal import Decimal

from pay import is_made, salary_workday_cents, shift_pay_cents, week_summary

TODAY = date(2026, 12, 23)


def job(**kw):
    base = {"id": 1, "name": "Job", "color": None, "pay_frequency": None, "last_payday": None, "pay_type": "hourly", "hourly_rate": Decimal("20.00"), "salary_amount": None, "work_days": []}
    base.update(kw)
    return base


def shift(**kw):
    base = {"job_id": 1, "shift_date": date(2026, 12, 24), "planned_minutes": 240, "actual_minutes": None,
            "pay_amount": None, "status": "planned"}
    base.update(kw)
    return base


def test_hourly_pay_is_rate_times_planned_hours():
    assert shift_pay_cents(job(), shift()) == 8000


def test_hourly_pay_uses_actual_minutes_when_known():
    assert shift_pay_cents(job(), shift(actual_minutes=300)) == 10000


def test_an_entered_amount_wins():
    assert shift_pay_cents(job(), shift(pay_amount=Decimal("123.45"))) == 12345


def test_cancelled_shift_pays_nothing():
    assert shift_pay_cents(job(), shift(status="cancelled", pay_amount=Decimal("50"))) == 0


def test_per_shift_job_without_a_rate_pays_only_what_was_entered():
    per_shift = job(pay_type="per_gig", hourly_rate=None)

    assert shift_pay_cents(per_shift, shift()) == 0
    assert shift_pay_cents(per_shift, shift(pay_amount=Decimal("80"))) == 8000


def test_salary_workday_splits_the_year_over_the_chosen_days():
    assert salary_workday_cents(Decimal("52000"), [0, 1, 2, 3, 4]) == 20000
    assert salary_workday_cents(Decimal("52000"), [0, 2]) == 50000


def test_salary_workday_defaults_to_five_days_and_handles_no_salary():
    assert salary_workday_cents(Decimal("52000"), []) == 20000
    assert salary_workday_cents(None, [0]) == 0


def test_made_is_completed_or_planned_in_the_past():
    assert is_made(shift(status="completed", shift_date=date(2026, 12, 30)), TODAY)
    assert is_made(shift(shift_date=date(2026, 12, 22)), TODAY)
    assert not is_made(shift(shift_date=date(2026, 12, 23)), TODAY)
    assert not is_made(shift(status="cancelled", shift_date=date(2026, 12, 20)), TODAY)


def test_week_summary_splits_hustle_and_salary():
    jobs = [job(), job(id=2, pay_type="salary", hourly_rate=None, salary_amount=Decimal("52000"), work_days=[0, 1, 2, 3, 4])]
    shifts = [
        shift(shift_date=date(2026, 12, 21)),  # past hustle: made
        shift(shift_date=date(2026, 12, 25)),  # future hustle
        shift(job_id=2, shift_date=date(2026, 12, 22)),
        shift(job_id=2, shift_date=date(2026, 12, 24)),
        shift(shift_date=date(2026, 12, 22), status="cancelled"),
    ]

    result = week_summary(date(2026, 12, 21), date(2026, 12, 27), jobs, shifts, TODAY)

    assert result["hustle"] == {"planned_cents": 16000, "made_cents": 8000, "shifts": 2}
    assert result["salary"] == {"workday_cents": 20000, "planned_cents": 40000, "made_cents": 20000, "shifts": 2}
    assert result["total"] == {"planned_cents": 56000, "made_cents": 28000}
    assert result["start"] == "2026-12-21"


def test_week_summary_without_a_salary_job_has_no_salary_section():
    result = week_summary(date(2026, 12, 21), date(2026, 12, 27), [job()], [], TODAY)

    assert result["salary"] is None
    assert result["total"] == {"planned_cents": 0, "made_cents": 0}


def test_payday_estimate_adds_the_shifts_since_the_previous_payday():
    sams = job(name="Sams Club", color=None, pay_frequency="biweekly", last_payday=date(2026, 12, 31))
    shifts = [
        shift(shift_date=date(2026, 12, 17)),  # on the previous payday: counts for the next check
        shift(shift_date=date(2026, 12, 30)),  # day before payday: counts
        shift(shift_date=date(2026, 12, 31)),  # payday itself: next check
        shift(shift_date=date(2026, 12, 16)),  # before the previous payday: an earlier check
        shift(shift_date=date(2026, 12, 20), status="cancelled"),
    ]

    result = week_summary(date(2026, 12, 28), date(2027, 1, 3), [sams], shifts, TODAY)

    assert result["paydays"] == [
        {"job_id": 1, "job_name": "Sams Club", "color": None, "date": "2026-12-31", "estimate_cents": 16000}
    ]


def test_jobs_without_a_pay_schedule_have_no_paydays():
    assert week_summary(date(2026, 12, 21), date(2026, 12, 27), [job()], [], TODAY)["paydays"] == []
