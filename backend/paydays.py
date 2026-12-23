"""When a job pays. Pure date math, no database. Unit-tested in tests/unit/test_paydays.py.

A job saves how often it pays and one real payday (`last_payday`); every other
payday is worked out from it, forwards and backwards:
- weekly / biweekly: every 7 / 14 days from that date.
- monthly: that day of the month (a 31st pays on the last day of shorter months).
- semimonthly: that day and the day 15 days away in the month (the 1st and 16th,
  the 15th and 30th), shorter months clamped to their last day.
"""

import calendar
from datetime import date, timedelta

FREQUENCIES = ("weekly", "biweekly", "semimonthly", "monthly")
_STEP_DAYS = {"weekly": 7, "biweekly": 14}


def _clamped(year: int, month: int, day: int) -> date:
    return date(year, month, min(day, calendar.monthrange(year, month)[1]))


def paydays_between(frequency: str, anchor: date, start: date, end: date) -> list[date]:
    """Every payday from start to end, both included, oldest first."""
    if end < start:
        return []
    if frequency in _STEP_DAYS:
        step = _STEP_DAYS[frequency]
        first = anchor + timedelta(days=-((anchor - start).days // step) * step)
        # first is the earliest anchor + k*step that is >= start
        result = []
        day = first
        while day <= end:
            result.append(day)
            day += timedelta(days=step)
        return result

    days = [anchor.day]
    if frequency == "semimonthly":
        days.append(anchor.day + 15 if anchor.day <= 15 else anchor.day - 15)
    result = set()
    year, month = start.year, start.month
    while (year, month) <= (end.year, end.month):
        for d in days:
            payday = _clamped(year, month, d)
            if start <= payday <= end:
                result.add(payday)
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)
    return sorted(result)
