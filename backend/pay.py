"""What a shift pays, and the week's totals. Pure functions, no database.

Money is whole cents. Tips are not counted yet. Unit-tested in tests/unit/test_pay.py.
"""

from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

from paydays import paydays_between

WORKDAYS_IF_UNSET = 5  # a salary with no days picked is split over a Mon-Fri week
WEEKS_PER_YEAR = 52


def to_cents(dollars: Decimal) -> int:
    return int((dollars * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def salary_workday_cents(salary_amount, work_days) -> int:
    """One work day of a yearly salary: salary / 52 weeks / work days a week."""
    if not salary_amount:
        return 0
    days = len(work_days or []) or WORKDAYS_IF_UNSET
    return to_cents(Decimal(salary_amount) / WEEKS_PER_YEAR / days)


def shift_pay_cents(job: dict, shift: dict) -> int:
    """The pay for one shift: what the user entered, else worked out from the job."""
    if shift["status"] == "cancelled":
        return 0
    if shift["pay_amount"] is not None:
        return to_cents(Decimal(shift["pay_amount"]))
    if job["pay_type"] == "salary":
        return salary_workday_cents(job["salary_amount"], job["work_days"])
    if not job["hourly_rate"]:
        return 0  # a per-shift job with no rate saved: the amount comes from the shift
    minutes = shift["actual_minutes"] if shift["actual_minutes"] is not None else shift["planned_minutes"]
    return to_cents(Decimal(job["hourly_rate"]) * minutes / 60)


def is_made(shift: dict, today: date) -> bool:
    """Counted as made: marked completed, or planned and already in the past.

    A stand-in until shifts get checked off on their own (see #66).
    """
    if shift["status"] == "completed":
        return True
    return shift["status"] == "planned" and shift["shift_date"] < today


def week_summary(start: date, end: date, jobs: list[dict], shifts: list[dict], today: date) -> dict:
    """The earnings report's numbers for start..end (see frontend/src/earnings.js)."""
    by_id = {j["id"]: j for j in jobs}
    hustle = {"planned_cents": 0, "made_cents": 0, "shifts": 0}
    salary_jobs = [j for j in jobs if j["pay_type"] == "salary"]
    salary = None
    if salary_jobs:
        first = salary_jobs[0]
        salary = {
            "workday_cents": salary_workday_cents(first["salary_amount"], first["work_days"]),
            "planned_cents": 0,
            "made_cents": 0,
            "shifts": 0,
        }

    for shift in shifts:
        job = by_id.get(shift["job_id"])
        if job is None or shift["status"] == "cancelled" or not start <= shift["shift_date"] <= end:
            continue
        bucket = salary if job["pay_type"] == "salary" else hustle
        cents = shift_pay_cents(job, shift)
        bucket["planned_cents"] += cents
        bucket["shifts"] += 1
        if is_made(shift, today):
            bucket["made_cents"] += cents

    parts = [hustle] + ([salary] if salary else [])
    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "hustle": hustle,
        "salary": salary,
        "total": {
            "planned_cents": sum(p["planned_cents"] for p in parts),
            "made_cents": sum(p["made_cents"] for p in parts),
        },
        "paydays": payday_estimates(start, end, jobs, shifts),
    }


# How far back to look for the payday before one (the longest pay period is a month)
LOOKBACK_DAYS = 62


def payday_estimates(start: date, end: date, jobs: list[dict], shifts: list[dict]) -> list[dict]:
    """Each payday that falls in start..end with an estimate of the check.

    The estimate is the pay for the job's shifts from the previous payday up to the
    day before this one, before taxes. `shifts` must reach back LOOKBACK_DAYS before start.
    """
    result = []
    for job in jobs:
        if not job.get("pay_frequency") or not job.get("last_payday"):
            continue
        frequency, anchor = job["pay_frequency"], job["last_payday"]
        for payday in paydays_between(frequency, anchor, start, end):
            before = paydays_between(frequency, anchor, payday - timedelta(days=LOOKBACK_DAYS), payday - timedelta(days=1))
            period_start = before[-1] if before else payday - timedelta(days=LOOKBACK_DAYS)
            cents = sum(
                shift_pay_cents(job, s)
                for s in shifts
                if s["job_id"] == job["id"] and s["status"] != "cancelled"
                and period_start <= s["shift_date"] < payday
            )
            result.append({
                "job_id": job["id"],
                "job_name": job["name"],
                "color": job["color"],
                "date": payday.isoformat(),
                "estimate_cents": cents,
            })
    return sorted(result, key=lambda p: (p["date"], p["job_id"]))
