"""Unit tests for the test-database safety guard (no database needed)."""

import pytest

from db_guard import UnsafeTestDatabaseUrl, ensure_safe_test_db_url


@pytest.mark.parametrize(
    "url",
    [
        "postgresql://u:p@db.abcdefgh.supabase.co:5432/postgres",
        "postgresql://u:p@aws-0-us-east-1.pooler.supabase.com:6543/postgres",
    ],
)
def test_guard_rejects_supabase_url(url):
    # Arrange: url is a Supabase direct or pooler connection string

    # Act
    with pytest.raises(UnsafeTestDatabaseUrl):
        ensure_safe_test_db_url(url)

    # Assert: raising is the whole behavior


def test_guard_rejects_supabase_url_case_insensitively():
    # Arrange
    url = "postgresql://u:p@DB.ABCDEFGH.SUPABASE.CO:5432/postgres"

    # Act
    with pytest.raises(UnsafeTestDatabaseUrl):
        ensure_safe_test_db_url(url)

    # Assert: raising is the whole behavior


def test_guard_error_message_does_not_leak_the_url():
    # Arrange
    url = "postgresql://user:hunter2@db.abcdefgh.supabase.co:5432/postgres"

    # Act
    with pytest.raises(UnsafeTestDatabaseUrl) as exc_info:
        ensure_safe_test_db_url(url)

    # Assert
    assert "hunter2" not in str(exc_info.value)


def test_guard_accepts_local_docker_url():
    # Arrange
    url = "postgresql://postgres:postgres@localhost:5433/weekly_hustle_test"

    # Act
    result = ensure_safe_test_db_url(url)

    # Assert: no exception, nothing returned
    assert result is None
