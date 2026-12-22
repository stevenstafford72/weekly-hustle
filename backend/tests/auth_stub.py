"""A stand-in for Supabase's auth.users table in the Docker test database.

schema.sql references auth.users(id). Plain Postgres has no auth schema, so the
tests (and schema_check.py's reference build) create this minimal table first.
Only the id column matters to our tables.
"""

AUTH_STUB_SQL = """
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id UUID PRIMARY KEY);
"""
