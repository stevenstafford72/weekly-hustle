"""A stand-in for Supabase's auth.users table in the Docker test database.

schema.sql references auth.users(id). Plain Postgres has no auth schema, so the
tests (and schema_check.py's reference build) create this minimal table first.
Only the id column matters to our tables.
"""

from uuid import UUID

# Two signed-in users for the integration tests. Rows are owned by USER_A by default.
USER_A = UUID("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa")
USER_B = UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb")

AUTH_STUB_SQL = """
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id UUID PRIMARY KEY);
"""
