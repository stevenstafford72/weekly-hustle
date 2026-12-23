from datetime import date

import pytest

from paydays import paydays_between


def test_biweekly_counts_forwards_and_backwards_from_the_anchor():
    result = paydays_between("biweekly", date(2026, 12, 31), date(2026, 12, 14), date(2027, 1, 31))

    assert result == [date(2026, 12, 17), date(2026, 12, 31), date(2027, 1, 14), date(2027, 1, 28)]


def test_weekly_is_every_seven_days_and_may_be_empty():
    assert paydays_between("weekly", date(2026, 12, 24), date(2026, 12, 21), date(2026, 12, 27)) == [date(2026, 12, 24)]
    assert paydays_between("biweekly", date(2026, 12, 31), date(2027, 1, 1), date(2027, 1, 13)) == []


def test_monthly_uses_the_anchor_day_clamped_to_short_months():
    result = paydays_between("monthly", date(2026, 12, 31), date(2027, 1, 1), date(2027, 3, 31))

    assert result == [date(2027, 1, 31), date(2027, 2, 28), date(2027, 3, 31)]


@pytest.mark.parametrize("anchor,expected", [
    (date(2026, 12, 1), [date(2027, 1, 1), date(2027, 1, 16)]),
    (date(2026, 12, 15), [date(2027, 1, 15), date(2027, 1, 30)]),
    (date(2026, 12, 31), [date(2027, 1, 16), date(2027, 1, 31)]),
])
def test_semimonthly_pays_twice_a_month(anchor, expected):
    assert paydays_between("semimonthly", anchor, date(2027, 1, 1), date(2027, 1, 31)) == expected


def test_semimonthly_clamps_in_february():
    result = paydays_between("semimonthly", date(2026, 12, 15), date(2027, 2, 1), date(2027, 2, 28))

    assert result == [date(2027, 2, 15), date(2027, 2, 28)]


def test_a_range_that_ends_before_it_starts_is_empty():
    assert paydays_between("weekly", date(2026, 12, 24), date(2026, 12, 27), date(2026, 12, 21)) == []
