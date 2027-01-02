"""Weekly schedules: which dates a job's usual days fall on. Pure, so it is
unit-tested in tests/unit/test_schedule.py without a database.

Days of the week are numbers, Monday = 0 ... Sunday = 6 (Python's date.weekday()).
"""

from datetime import date, time, timedelta

# How far ahead real shifts are created from a job's weekly schedule. Nine weeks
# always covers all of next month, so the month view's projection is complete.
SCHEDULE_WEEKS = 9


def schedule_dates(work_days: list[int], first: date, last: date) -> list[date]:
    """Every date from `first` to `last` (inclusive) that falls on one of the work days."""
    days = set(work_days)
    dates = []
    current = first
    while current <= last:
        if current.weekday() in days:
            dates.append(current)
        current += timedelta(days=1)
    return dates


def shift_minutes(start: time, end: time) -> int:
    """Length of a shift from start to end; an end earlier than the start runs past midnight."""
    start_min = start.hour * 60 + start.minute
    end_min = end.hour * 60 + end.minute
    return (end_min - start_min) % (24 * 60)
