"""Guards for the GitHub Actions workflows (no network, no database)."""

from pathlib import Path

import pytest
import yaml

WORKFLOWS = Path(__file__).resolve().parents[3] / ".github" / "workflows"


def load(name: str) -> dict:
    return yaml.safe_load((WORKFLOWS / name).read_text(encoding="utf-8"))


def triggers(workflow: dict) -> dict:
    # YAML 1.1 reads the bare key `on` as the boolean True.
    return workflow.get("on") or workflow[True]


def test_playwright_waits_for_the_unit_test_jobs():
    jobs = load("playwright.yml")["jobs"]

    assert {"backend-tests", "frontend-tests"} <= set(jobs)
    assert set(jobs["playwright"]["needs"]) == {"backend-tests", "frontend-tests"}


def test_schema_drift_runs_on_schema_changes_nightly_and_on_demand():
    on = triggers(load("schema-drift.yml"))

    assert "backend/schema.sql" in on["push"]["paths"]
    assert "backend/migrations/**" in on["push"]["paths"]
    assert on["schedule"][0]["cron"]
    assert "workflow_dispatch" in on


def test_schema_drift_checks_dev_only_from_a_secret():
    workflow = load("schema-drift.yml")
    job = workflow["jobs"]["drift"]
    text = (WORKFLOWS / "schema-drift.yml").read_text(encoding="utf-8")

    assert job["env"]["DEV_DATABASE_URL"] == "${{ secrets.DEV_DATABASE_URL }}"
    assert "--target-env DEV_DATABASE_URL" in text
    assert "PROD_DATABASE_URL" not in text  # prod is a separate, approved ticket (#118)
    # The reference database must be the throwaway one, never a Supabase address.
    assert "supabase" not in job["env"]["TEST_DATABASE_URL"].lower()


def test_schema_drift_fails_loudly_when_the_secret_is_missing():
    steps = load("schema-drift.yml")["jobs"]["drift"]["steps"]
    guard = next(s for s in steps if s.get("name") == "Secret missing")

    assert guard["if"] == "env.DEV_DATABASE_URL == ''"
    assert "exit 1" in guard["run"]
