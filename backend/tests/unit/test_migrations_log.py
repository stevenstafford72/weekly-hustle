"""Migration files and the log in migrations/README.md must stay in step."""

import re
from pathlib import Path

MIGRATIONS_DIR = Path(__file__).resolve().parents[2] / "migrations"
FILES = sorted(MIGRATIONS_DIR.glob("*.sql"))
README = (MIGRATIONS_DIR / "README.md").read_text(encoding="utf-8")


def test_there_is_at_least_one_migration():
    assert FILES, "migrations/ has no .sql files"


def test_file_names_follow_nnn_description():
    bad = [f.name for f in FILES if not re.fullmatch(r"\d{3}_[a-z0-9_]+\.sql", f.name)]
    assert bad == []


def test_numbers_start_at_001_with_no_gaps_or_duplicates():
    numbers = [int(f.name[:3]) for f in FILES]
    assert numbers == list(range(1, len(FILES) + 1))


def test_every_migration_has_a_complete_row_in_the_log():
    problems = []
    for f in FILES:
        rows = [line for line in README.splitlines() if line.startswith("|") and f"`{f.name}`" in line]
        if len(rows) != 1:
            problems.append(f"{f.name}: expected 1 log row, found {len(rows)}")
            continue
        cells = [c.strip() for c in rows[0].strip().strip("|").split("|")]
        if len(cells) != 6 or not all(cells):
            problems.append(f"{f.name}: log row needs 6 non-empty cells (use 'pending' for dates)")
    assert problems == []
