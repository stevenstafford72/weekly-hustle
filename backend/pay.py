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


def week_summary(start: date, end: date, jobs: list[dict], shifts: list[dict], today: date, entries: list[dict] = ()) -> dict:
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

    per_job = {}  # what each hustle job adds to the week
    for shift in shifts:
        job = by_id.get(shift["job_id"])
        if job is None or shift["status"] == "cancelled" or not start <= shift["shift_date"] <= end:
            continue
        bucket = salary if job["pay_type"] == "salary" else hustle
        cents = shift_pay_cents(job, shift)
        if job.get("tips_paid") == "cash":
            # cash tips are paid out on the day; tips on the paycheck go to the payday instead
            cents += to_cents(Decimal(shift.get("tips") or 0))
        bucket["planned_cents"] += cents
        bucket["shifts"] += 1
        if is_made(shift, today):
            bucket["made_cents"] += cents
        if bucket is hustle:
            line = per_job.setdefault(
                job["id"],
                {
                    "job_id": job["id"],
                    "job_name": job.get("name"),
                    "amount_cents": 0,
                    "tips_cents": 0,
                    "tips_made_cents": 0,
                    "tips_on_check": job.get("tips_paid") == "check",
                },
            )
            tips = to_cents(Decimal(shift.get("tips") or 0))
            # the amount is the pay alone; cash tips are in `cents` too
            line["amount_cents"] += cents - (tips if job.get("tips_paid") == "cash" else 0)
            line["tips_cents"] += tips
            if is_made(shift, today):
                line["tips_made_cents"] += tips

    parts = [hustle] + ([salary] if salary else [])
    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "hustle": hustle,
        "salary": salary,
        "breakdown": sorted(per_job.values(), key=lambda j: (-j["amount_cents"], j["job_id"])),
        "total": {
            "planned_cents": sum(p["planned_cents"] for p in parts),
            "made_cents": sum(p["made_cents"] for p in parts),
        },
        "paydays": payday_estimates(start, end, jobs, shifts, entries),
    }


# How far back to look for the payday before one (the longest pay period is a month)
LOOKBACK_DAYS = 62

PERIODS_PER_YEAR = {"weekly": 52, "biweekly": 26, "semimonthly": 24, "monthly": 12}


def _entry_cents(entry: dict) -> tuple[int, int | None]:
    gross = None if entry["gross"] is None else to_cents(Decimal(entry["gross"]))
    return to_cents(Decimal(entry["take_home"])), gross


def payday_estimates(start: date, end: date, jobs: list[dict], shifts: list[dict], entries: list[dict] = ()) -> list[dict]:
    """Each payday that falls in start..end, with the check worked out.

    Paydays are counted from the job's last payday, forwards and backwards. Per payday:
    - gross_cents: a salary's yearly amount over the checks in a year; otherwise the pay
      for the job's shifts from the previous payday up to the day before this one (plus
      their tips when tips come on the paycheck).
    - estimate_cents: the take-home we expect. A salary repeats the newest check the user
      entered (so a raise carries forward); other jobs apply the share of gross the user
      took home last time. With nothing entered yet it is the gross ("before_taxes").
    - take_home_cents / received: what the user entered for this payday, once they did.
    `shifts` must reach back LOOKBACK_DAYS before start; `entries` are the user's paydays
    table rows ({job_id, pay_date, take_home, gross}).
    """
    result = []
    for job in jobs:
        frequency, anchor = job.get("pay_frequency"), job.get("last_payday")
        if frequency not in PERIODS_PER_YEAR or anchor is None:
            continue
        mine = sorted((e for e in entries if e["job_id"] == job["id"]), key=lambda e: e["pay_date"])
        by_date = {e["pay_date"]: e for e in mine}

        for payday in paydays_between(frequency, anchor, start, end):
            before = paydays_between(frequency, anchor, payday - timedelta(days=LOOKBACK_DAYS), payday - timedelta(days=1))
            period_start = before[-1] if before else payday - timedelta(days=LOOKBACK_DAYS)
            earlier = [_entry_cents(e) + (e["pay_date"],) for e in mine if e["pay_date"] < payday]

            # gross for this check
            if job["pay_type"] == "salary":
                gross = to_cents(Decimal(job["salary_amount"] or 0) / PERIODS_PER_YEAR[frequency])
            else:
                gross = 0
                for s in shifts:
                    if s["job_id"] != job["id"] or s["status"] == "cancelled" or not period_start <= s["shift_date"] < payday:
                        continue
                    gross += shift_pay_cents(job, s)
                    if job.get("tips_paid") == "check":
                        gross += to_cents(Decimal(s.get("tips") or 0))

            # take-home we expect
            estimate, basis = gross, "before_taxes"
            if job["pay_type"] == "salary":
                if earlier:
                    estimate, basis = earlier[-1][0], "last_check"
                elif job.get("check_take_home") is not None:
                    estimate, basis = to_cents(Decimal(job["check_take_home"])), "last_check"
            else:
                with_gross = [(t, g) for t, g, _ in earlier if g]
                if with_gross:
                    take, base = with_gross[-1]
                elif job.get("check_take_home") is not None and job.get("check_gross"):
                    take, base = to_cents(Decimal(job["check_take_home"])), to_cents(Decimal(job["check_gross"]))
                else:
                    take, base = None, None
                if base:
                    estimate, basis = int((Decimal(gross) * take / base).quantize(Decimal("1"), rounding=ROUND_HALF_UP)), "take_home_share"

            item = {
                "job_id": job["id"],
                "job_name": job["name"],
                "color": job["color"],
                "pay_type": job["pay_type"],
                "date": payday.isoformat(),
                "gross_cents": gross,
                "estimate_cents": estimate,
                "basis": basis,
                "received": payday in by_date,
                "take_home_cents": estimate,
            }
            if payday in by_date:
                take_home, entered_gross = _entry_cents(by_date[payday])
                item["take_home_cents"] = take_home
                if entered_gross is not None:
                    item["gross_cents"] = entered_gross
            item["taken_out_cents"] = max(0, item["gross_cents"] - item["take_home_cents"])
            result.append(item)
    return sorted(result, key=lambda p: (p["date"], p["job_id"]))
