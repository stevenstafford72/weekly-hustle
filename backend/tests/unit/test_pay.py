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


def entry(day, take_home, gross=None, job_id=1):
    return {"job_id": job_id, "pay_date": day, "take_home": Decimal(take_home),
            "gross": None if gross is None else Decimal(gross)}


def paydays_of(jobs, shifts, entries=(), start=date(2026, 12, 28), end=date(2027, 1, 3)):
    return week_summary(start, end, jobs, shifts, TODAY, list(entries))["paydays"]


def test_hourly_payday_gross_is_the_shifts_since_the_previous_payday():
    sams = job(name="Sams Club", pay_frequency="biweekly", last_payday=date(2026, 12, 17))
    shifts = [
        shift(shift_date=date(2026, 12, 17)),  # on the previous payday: counts for the next check
        shift(shift_date=date(2026, 12, 30)),  # day before payday: counts
        shift(shift_date=date(2026, 12, 31)),  # payday itself: next check
        shift(shift_date=date(2026, 12, 16)),  # before the previous payday: an earlier check
        shift(shift_date=date(2026, 12, 20), status="cancelled"),
    ]

    (payday,) = paydays_of([sams], shifts)

    assert (payday["date"], payday["job_name"], payday["gross_cents"]) == ("2026-12-31", "Sams Club", 16000)
    assert (payday["estimate_cents"], payday["basis"], payday["received"]) == (16000, "before_taxes", False)


def test_hourly_estimate_applies_the_take_home_share_of_the_last_check():
    sams = job(pay_frequency="biweekly", last_payday=date(2026, 12, 17),
               check_take_home=Decimal("840"), check_gross=Decimal("1000"))

    (payday,) = paydays_of([sams], [shift(shift_date=date(2026, 12, 20))])

    assert (payday["gross_cents"], payday["estimate_cents"], payday["basis"]) == (8000, 6720, "take_home_share")
    assert payday["taken_out_cents"] == 1280


def test_a_newer_entry_with_a_gross_changes_the_share():
    sams = job(pay_frequency="biweekly", last_payday=date(2026, 12, 17),
               check_take_home=Decimal("840"), check_gross=Decimal("1000"))
    entries = [entry(date(2026, 12, 17), "700", "1000")]  # took home 70% this time

    (payday,) = paydays_of([sams], [shift(shift_date=date(2026, 12, 20))], entries)

    assert payday["estimate_cents"] == 5600


def test_salary_gross_is_the_year_over_the_checks_and_the_estimate_is_the_last_check():
    momentum = job(pay_type="salary", hourly_rate=None, salary_amount=Decimal("60000"),
                   pay_frequency="biweekly", last_payday=date(2026, 12, 17), check_take_home=Decimal("1740"))

    (payday,) = paydays_of([momentum], [])

    assert (payday["gross_cents"], payday["estimate_cents"], payday["basis"]) == (230769, 174000, "last_check")
    assert payday["taken_out_cents"] == 56769


def test_a_raise_entered_on_a_payday_carries_to_the_later_checks():
    momentum = job(pay_type="salary", hourly_rate=None, salary_amount=Decimal("60000"),
                   pay_frequency="biweekly", last_payday=date(2026, 12, 17), check_take_home=Decimal("1740"))
    entries = [entry(date(2026, 12, 17), "1800")]

    (payday,) = paydays_of([momentum], [], entries)

    assert payday["estimate_cents"] == 180000


def test_a_salary_with_nothing_entered_estimates_the_gross():
    momentum = job(pay_type="salary", hourly_rate=None, salary_amount=Decimal("52000"),
                   pay_frequency="weekly", last_payday=date(2026, 12, 24))

    (payday,) = paydays_of([momentum], [])

    assert (payday["estimate_cents"], payday["basis"]) == (100000, "before_taxes")


def test_an_entered_payday_is_received_and_shows_what_was_entered():
    momentum = job(pay_type="salary", hourly_rate=None, salary_amount=Decimal("60000"),
                   pay_frequency="biweekly", last_payday=date(2026, 12, 17), check_take_home=Decimal("1740"))
    entries = [entry(date(2026, 12, 31), "2500")]  # a bonus

    (payday,) = paydays_of([momentum], [], entries)

    assert payday["received"] is True
    assert (payday["take_home_cents"], payday["estimate_cents"], payday["taken_out_cents"]) == (250000, 174000, 0)


def test_tips_on_the_paycheck_are_part_of_the_gross_and_cash_tips_are_not():
    on_check = job(pay_frequency="biweekly", last_payday=date(2026, 12, 17), tips_paid="check")
    cash = job(pay_frequency="biweekly", last_payday=date(2026, 12, 17), tips_paid="cash")
    shifts = [shift(shift_date=date(2026, 12, 20), tips=Decimal("30"))]

    assert paydays_of([on_check], shifts)[0]["gross_cents"] == 8000 + 3000
    assert paydays_of([cash], shifts)[0]["gross_cents"] == 8000


def test_a_job_paid_out_each_shift_has_no_paydays():
    valet = job(pay_frequency="per_shift")

    assert paydays_of([valet], [shift()]) == []


def test_jobs_without_a_pay_schedule_have_no_paydays():
    assert week_summary(date(2026, 12, 21), date(2026, 12, 27), [job()], [], TODAY)["paydays"] == []


def test_cash_tips_count_on_the_shifts_day_and_check_tips_do_not():
    shifts = [shift(shift_date=date(2026, 12, 21), tips=Decimal("30"))]  # a past shift: made
    week = (date(2026, 12, 21), date(2026, 12, 27))

    cash = week_summary(*week, [job(tips_paid="cash")], shifts, TODAY)["hustle"]
    on_check = week_summary(*week, [job(tips_paid="check")], shifts, TODAY)["hustle"]
    none = week_summary(*week, [job()], shifts, TODAY)["hustle"]

    assert (cash["planned_cents"], cash["made_cents"]) == (11000, 11000)
    assert (on_check["planned_cents"], none["planned_cents"]) == (8000, 8000)


def test_a_per_shift_job_counts_what_was_made_plus_cash_tips():
    valet = job(pay_type="per_gig", hourly_rate=None, pay_frequency="per_shift", tips_paid="cash")
    shifts = [shift(shift_date=date(2026, 12, 22), pay_amount=Decimal("60"), tips=Decimal("45.50"), status="completed")]

    result = week_summary(date(2026, 12, 21), date(2026, 12, 27), [valet], shifts, TODAY)

    assert result["hustle"]["made_cents"] == 10550
    assert result["paydays"] == []


def test_the_breakdown_lists_each_hustle_job_with_pay_and_tips_apart():
    jobs = [
        job(id=1, name="Cafe", tips_paid="cash"),
        job(id=2, name="Club", tips_paid="check", hourly_rate=Decimal("30")),
        job(id=3, name="Office", pay_type="salary", salary_amount=Decimal("60000")),
    ]
    shifts = [
        shift(job_id=1, tips=Decimal("12.50")),
        shift(job_id=2, tips=Decimal("5")),
        shift(job_id=3),
    ]
    result = week_summary(date(2026, 12, 21), date(2026, 12, 27), jobs, shifts, TODAY)

    cafe, club = sorted(result["breakdown"], key=lambda line: line["job_id"])
    assert [line["job_name"] for line in result["breakdown"]] == ["Club", "Cafe"]  # biggest first
    assert (cafe["tips_cents"], cafe["tips_on_check"]) == (1250, False)
    assert (club["tips_cents"], club["tips_on_check"]) == (500, True)
    # pay plus the cash tips is what the ring totals; tips on a paycheck are not in it
    assert cafe["amount_cents"] + club["amount_cents"] + cafe["tips_cents"] == result["hustle"]["planned_cents"]


def test_the_breakdown_counts_tips_of_made_shifts_apart():
    shifts = [
        shift(shift_date=date(2026, 12, 21), tips=Decimal("12")),  # past: made
        shift(shift_date=date(2026, 12, 25), tips=Decimal("8")),  # future
    ]
    result = week_summary(date(2026, 12, 21), date(2026, 12, 27), [job(tips_paid="cash")], shifts, TODAY)

    line = result["breakdown"][0]
    assert (line["tips_cents"], line["tips_made_cents"]) == (2000, 1200)
