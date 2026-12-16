"""Safety guard for the integration-test database.

Kept as a plain function in its own module so it can be unit-tested without a
database. The integration fixtures call it before opening any connection.
"""


class UnsafeTestDatabaseUrl(Exception):
    """TEST_DATABASE_URL points somewhere tests must never touch."""


def ensure_safe_test_db_url(url: str) -> None:
    """Raise UnsafeTestDatabaseUrl if the URL looks like a Supabase database.

    The message deliberately does not repeat the URL: it may contain a password,
    and pytest output ends up in terminals and logs.
    """
    if "supabase" in url.lower():
        raise UnsafeTestDatabaseUrl(
            "Refusing to run: TEST_DATABASE_URL contains 'supabase'. "
            "Integration tests wipe every table. Point it at the local Docker "
            "database (see .env.example)."
        )
