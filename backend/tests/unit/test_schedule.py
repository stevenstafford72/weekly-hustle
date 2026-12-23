from datetime import date, time

from schedule import SCHEDULE_WEEKS, schedule_dates, shift_minutes


def test_schedule_fills_six_weeks():
    assert SCHEDULE_WEEKS == 6


def test_schedule_dates_picks_only_the_chosen_weekdays():
    # 2026-12-21 is a Monday
    dates = schedule_dates([0, 2], date(2026, 12, 21), date(2027, 1, 3))

    assert dates == [date(2026, 12, 21), date(2026, 12, 23), date(2026, 12, 28), date(2026, 12, 30)]


def test_schedule_dates_range_is_inclusive_and_may_be_empty():
    assert schedule_dates([6], date(2026, 12, 21), date(2026, 12, 27)) == [date(2026, 12, 27)]
    assert schedule_dates([], date(2026, 12, 21), date(2026, 12, 27)) == []
    assert schedule_dates([0], date(2026, 12, 22), date(2026, 12, 21)) == []


def test_shift_minutes_handles_past_midnight():
    assert shift_minutes(time(8), time(16)) == 480
    assert shift_minutes(time(22), time(2)) == 240
