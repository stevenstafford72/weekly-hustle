"""Schema drift check: does a real database match backend/schema.sql?

Why: schema changes are applied by hand in Supabase, so dev and prod can drift
away from schema.sql (and from each other) without anyone noticing.

How: schema.sql is built into a scratch schema in the throwaway Docker test DB and
snapshotted. A target database (dev, prod, ...) is snapshotted the same way, and the
two are compared: tables, columns (type, NOT NULL, default), constraints and indexes.
Everything is read-only against the target.

Run from backend/ (see migrations/README.md for the full workflow):

    python schema_check.py --print-sql                       # query to paste in the Supabase SQL editor
    python schema_check.py --snapshot-file snapshots/prod.json
    python schema_check.py --target-env DATABASE_URL         # connect read-only to that env var's database

Exit code 0 = no drift, 1 = drift found, 2 = could not run the check.
"""

import argparse
import json
import os
import re
import sys
import uuid
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

BACKEND_DIR = Path(__file__).resolve().parent
SCHEMA_SQL = BACKEND_DIR / "schema.sql"

# One read-only query that returns ONE json value (column "snapshot"). Meant to be
# pasted into the Supabase SQL editor for databases whose URL we never hold locally.
# Constraints and indexes are compared by definition, not name, where possible.
# NOT NULL constraints are left out of pg_constraint because the column's not_null
# flag already covers them (and newer Postgres versions list them there).
SNAPSHOT_SQL_TEMPLATE = """\
SELECT jsonb_build_object(
  'columns', (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'table', c.relname,
             'column', a.attname,
             'type', format_type(a.atttypid, a.atttypmod),
             'not_null', a.attnotnull,
             'default', pg_get_expr(d.adbin, d.adrelid)
           ) ORDER BY c.relname, a.attname), '[]'::jsonb)
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE n.nspname = '{schema}' AND c.relkind = 'r'
      AND a.attnum > 0 AND NOT a.attisdropped
  ),
  'constraints', (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'table', c.relname,
             'definition', pg_get_constraintdef(k.oid)
           ) ORDER BY c.relname, pg_get_constraintdef(k.oid)), '[]'::jsonb)
    FROM pg_constraint k
    JOIN pg_class c ON c.oid = k.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = '{schema}' AND k.contype IN ('p', 'f', 'u', 'c')
  ),
  'indexes', (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'table', tablename,
             'definition', indexdef
           ) ORDER BY tablename, indexdef), '[]'::jsonb)
    FROM pg_indexes
    WHERE schemaname = '{schema}'
  )
) AS snapshot;
"""

_SCHEMA_NAME = re.compile(r"^[a-z_][a-z0-9_]*$")


def snapshot_sql(schema: str = "public") -> str:
    """The snapshot query for one schema. The name is validated, never user text."""
    if not _SCHEMA_NAME.match(schema):
        raise ValueError(f"Unsafe schema name: {schema!r}")
    return SNAPSHOT_SQL_TEMPLATE.replace("{schema}", schema)


def normalize(raw: dict, schema: str = "public") -> dict:
    """Turn the raw query result into a comparable form.

    Strips the schema name from definitions (a scratch schema must compare equal to
    `public`) and keys columns by "table.column".
    """

    def strip(text):
        if text is None:
            return None
        return text.replace(f'"{schema}".', "").replace(f"{schema}.", "")

    return {
        "columns": {
            f"{c['table']}.{c['column']}": {
                "type": c["type"],
                "not_null": c["not_null"],
                "default": strip(c["default"]),
            }
            for c in raw["columns"]
        },
        "constraints": sorted(f"{k['table']}: {strip(k['definition'])}" for k in raw["constraints"]),
        "indexes": sorted(f"{i['table']}: {strip(i['definition'])}" for i in raw["indexes"]),
    }


def snapshot(conn: psycopg.Connection, schema: str = "public") -> dict:
    """Read-only snapshot of one schema, normalized."""
    # Unqualified names in definitions need the schema on the search path.
    conn.execute(sql.SQL("SET search_path TO {}").format(sql.Identifier(schema)))
    row = conn.execute(snapshot_sql(schema)).fetchone()
    raw = row["snapshot"] if isinstance(row, dict) else row[0]
    return normalize(raw, schema)


def diff(expected: dict, actual: dict) -> list[str]:
    """Human-readable differences. `expected` is schema.sql, `actual` is the target."""
    problems: list[str] = []

    exp_cols, act_cols = expected["columns"], actual["columns"]
    for name in sorted(exp_cols.keys() - act_cols.keys()):
        problems.append(f"missing in target: column {name} ({exp_cols[name]['type']})")
    for name in sorted(act_cols.keys() - exp_cols.keys()):
        problems.append(f"extra in target: column {name} ({act_cols[name]['type']})")
    for name in sorted(exp_cols.keys() & act_cols.keys()):
        for field in ("type", "not_null", "default"):
            if exp_cols[name][field] != act_cols[name][field]:
                problems.append(
                    f"differs: column {name} {field}: "
                    f"schema.sql has {exp_cols[name][field]!r}, target has {act_cols[name][field]!r}"
                )

    for kind, label in (("constraints", "constraint"), ("indexes", "index")):
        for item in sorted(set(expected[kind]) - set(actual[kind])):
            problems.append(f"missing in target: {label} {item}")
        for item in sorted(set(actual[kind]) - set(expected[kind])):
            problems.append(f"extra in target: {label} {item}")

    return problems


def build_reference(test_db_url: str) -> dict:
    """Build schema.sql into a scratch schema of the Docker test DB and snapshot it."""
    # Same guard the integration tests use: never build into Supabase.
    sys.path.insert(0, str(BACKEND_DIR / "tests"))
    from auth_stub import AUTH_STUB_SQL
    from db_guard import ensure_safe_test_db_url

    ensure_safe_test_db_url(test_db_url)

    name = f"schema_ref_{uuid.uuid4().hex[:8]}"
    with psycopg.connect(
        test_db_url, autocommit=True, row_factory=dict_row, connect_timeout=5
    ) as conn:
        conn.execute(AUTH_STUB_SQL)  # schema.sql references auth.users
        conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(name)))
        try:
            conn.execute(sql.SQL("SET search_path TO {}").format(sql.Identifier(name)))
            conn.execute(SCHEMA_SQL.read_text())
            return snapshot(conn, name)
        finally:
            conn.execute("SET search_path TO public")
            conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(name)))


def load_snapshot_file(path: Path) -> dict:
    """Read a snapshot saved from the Supabase SQL editor.

    The editor's JSON copy can be the bare object, a one-row list, or a row with a
    "snapshot" key (possibly holding the JSON as a string). All are accepted.
    """
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if isinstance(data, list) and len(data) == 1:
        data = data[0]
    if isinstance(data, dict) and "snapshot" in data:
        data = data["snapshot"]
    if isinstance(data, str):
        data = json.loads(data)
    if not isinstance(data, dict) or not {"columns", "constraints", "indexes"} <= data.keys():
        raise ValueError(f"{path} is not a schema snapshot (see: python schema_check.py --print-sql)")
    return normalize(data, "public")


def snapshot_target(env_var: str) -> dict:
    """Snapshot the database whose URL is in `env_var`, on a read-only connection."""
    url = os.environ.get(env_var)
    if not url:
        raise SystemExit(f"{env_var} is not set (it is read from the environment or .env).")
    with psycopg.connect(url, row_factory=dict_row, connect_timeout=10) as conn:
        conn.read_only = True
        return snapshot(conn, "public")


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Compare a database's schema with schema.sql.")
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--print-sql", action="store_true", help="print the snapshot query and exit")
    source.add_argument("--snapshot-file", type=Path, help="JSON saved from the snapshot query")
    source.add_argument("--target-env", metavar="VAR", help="name of an env var holding a database URL")
    args = parser.parse_args(argv)

    if args.print_sql:
        print(snapshot_sql("public"))
        return 0

    from dotenv import load_dotenv

    load_dotenv()
    test_db_url = os.environ.get("TEST_DATABASE_URL")
    if not test_db_url:
        print("TEST_DATABASE_URL is not set; it builds the schema.sql reference (see .env.example).")
        return 2

    try:
        expected = build_reference(test_db_url)
        if args.snapshot_file:
            actual = load_snapshot_file(args.snapshot_file)
            label = str(args.snapshot_file)
        else:
            actual = snapshot_target(args.target_env)
            label = args.target_env
    except (psycopg.OperationalError, ValueError, OSError) as exc:
        # Messages never include a connection URL.
        print(f"Could not run the check: {type(exc).__name__}: {exc}")
        print("If the reference build failed, start the test DB: docker compose -f docker-compose.test.yml up -d --wait")
        return 2

    problems = diff(expected, actual)
    if not problems:
        print(f"OK: {label} matches schema.sql")
        return 0
    print(f"DRIFT: {label} does not match schema.sql ({len(problems)} difference(s)):")
    for line in problems:
        print(f"  - {line}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
