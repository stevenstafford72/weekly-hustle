"""Unit tests for schema_check.diff / normalize / snapshot files (no database)."""

import json

import pytest

import schema_check


def make(columns=None, constraints=None, indexes=None):
    return {"columns": columns or {}, "constraints": constraints or [], "indexes": indexes or []}


def col(type_="text", not_null=False, default=None):
    return {"type": type_, "not_null": not_null, "default": default}


def test_diff_of_identical_snapshots_is_empty():
    snap = make({"jobs.name": col(not_null=True)}, ["jobs: PRIMARY KEY (id)"], ["jobs: CREATE INDEX x ON jobs (id)"])
    assert schema_check.diff(snap, snap) == []


def test_diff_reports_a_column_missing_in_the_target():
    expected = make({"jobs.color": col()})
    assert schema_check.diff(expected, make()) == ["missing in target: column jobs.color (text)"]


def test_diff_reports_an_extra_column_in_the_target():
    actual = make({"jobs.legacy": col("integer")})
    assert schema_check.diff(make(), actual) == ["extra in target: column jobs.legacy (integer)"]


def test_diff_reports_a_changed_default():
    expected = make({"jobs.notes": col(default="''::text")})
    actual = make({"jobs.notes": col(default=None)})
    assert schema_check.diff(expected, actual) == [
        "differs: column jobs.notes default: schema.sql has \"''::text\", target has None"
    ]


def test_diff_reports_a_changed_nullability_and_type():
    expected = make({"jobs.name": col("text", True)})
    actual = make({"jobs.name": col("character varying(10)", False)})
    problems = schema_check.diff(expected, actual)
    assert len(problems) == 2
    assert any("not_null" in p for p in problems) and any("type" in p for p in problems)


def test_diff_reports_a_missing_constraint_and_index():
    expected = make(constraints=["shifts: FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE"],
                    indexes=["jobs: CREATE INDEX i ON jobs (name)"])
    problems = schema_check.diff(expected, make())
    assert problems == [
        "missing in target: constraint shifts: FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE",
        "missing in target: index jobs: CREATE INDEX i ON jobs (name)",
    ]


def raw_snapshot(schema):
    return {
        "columns": [{"table": "jobs", "column": "id", "type": "integer", "not_null": True,
                     "default": f"nextval('{schema}.jobs_id_seq'::regclass)"}],
        "constraints": [{"table": "shifts", "definition": f"FOREIGN KEY (job_id) REFERENCES {schema}.jobs(id)"}],
        "indexes": [{"table": "jobs", "definition": f"CREATE UNIQUE INDEX jobs_pkey ON {schema}.jobs USING btree (id)"}],
    }


def test_normalize_makes_a_scratch_schema_equal_to_public():
    assert schema_check.normalize(raw_snapshot("scratch_ab12"), "scratch_ab12") == \
        schema_check.normalize(raw_snapshot("public"), "public")


@pytest.mark.parametrize("wrap", [
    lambda d: d,
    lambda d: [d],
    lambda d: [{"snapshot": d}],
    lambda d: {"snapshot": json.dumps(d)},
])
def test_load_snapshot_file_accepts_the_formats_the_sql_editor_produces(tmp_path, wrap):
    path = tmp_path / "prod.json"
    path.write_text(json.dumps(wrap(raw_snapshot("public"))), encoding="utf-8")
    assert schema_check.load_snapshot_file(path) == schema_check.normalize(raw_snapshot("public"))


def test_load_snapshot_file_rejects_other_json(tmp_path):
    path = tmp_path / "bad.json"
    path.write_text('{"hello": 1}', encoding="utf-8")
    with pytest.raises(ValueError):
        schema_check.load_snapshot_file(path)


@pytest.mark.parametrize("bad", ["public; DROP TABLE jobs", "Public", "a-b", ""])
def test_snapshot_sql_rejects_unsafe_schema_names(bad):
    with pytest.raises(ValueError):
        schema_check.snapshot_sql(bad)
