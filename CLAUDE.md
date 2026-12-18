# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Weekly Hustle: a Mon–Sun weekly planner for people juggling multiple jobs/side hustles. Users define jobs ("hustles") and plan shifts against them, and see projected weekly earnings.

Stack: React 19 + Vite frontend (deployed on Vercel), FastAPI backend, PostgreSQL on Supabase via `psycopg` (v3, raw SQL, no ORM).

## Commands

Backend (from `backend/`):
- Install: `pip install -r requirements.txt`
- Run dev server: `uvicorn main:app --reload` (or `fastapi dev main.py`)
- Requires `DATABASE_URL` in a `.env` file (loaded via `python-dotenv`).

Frontend (from `frontend/`):
- `npm install`, `npm run dev` (Vite on http://localhost:5173), `npm run build`, `npm run lint`, `npm test` (Vitest unit tests, e.g. `src/theme.test.js`)
- Requires `VITE_API_URL` pointing at the backend.

Tests (from `backend/`, pytest config in `pytest.ini`):
- Install: `pip install -r requirements-dev.txt` (includes `requirements.txt`; test tools never go in `requirements.txt`)
- `pytest -m unit`: fast tests in `tests/unit/`, no database
- `pytest -m integration`: `/jobs` API tests in `tests/integration/` against a throwaway local Docker Postgres. One-time setup: copy the `TEST_DATABASE_URL` line from `.env.example` into your `.env`. Use `127.0.0.1`, not `localhost` (on Windows `localhost` adds ~8s to every connection).
  - Start the test DB: `docker compose -f docker-compose.test.yml up -d --wait`
  - Stop it (discards its data): `docker compose -f docker-compose.test.yml down`
  - With `TEST_DATABASE_URL` unset the integration tests are skipped (reason shown); with the DB not running the run aborts telling you to start it. A URL containing `supabase` aborts the whole run.
  - The tables are rebuilt from `schema.sql` once per run and emptied before every test.
- Markers are applied by folder in `tests/conftest.py`. That file also forces a fake `DATABASE_URL`, so tests can never reach Supabase; integration tests reach the test DB only through `TEST_DATABASE_URL`.
- `/shifts` and `/weekly-shifts` have no integration tests yet (Phase 3).

## Architecture

- `backend/main.py` is the entire API: Pydantic models (`JobCreate`/`Job`, `ShiftCreate`/`Shift`) plus endpoints for `/jobs` (CRUD), `/shifts`, `/weekly-shifts?start=&end=` (shifts in a date range for the board), and `/db-check`. Each handler receives its connection through the `DbConn` dependency (`Depends(get_db)`, `dict_row` rows, commit before the response is sent); tests swap it with `app.dependency_overrides[get_db]`. `DATABASE_URL` is read per request, not at import.
- `backend/schema.sql` is the hand-maintained DB schema (no migrations tool); changes must also be applied manually in Supabase, as numbered files in `backend/migrations/` (see Schema changes below). Pydantic field constraints mirror the SQL `CHECK` constraints (`pay_type`, `status`, non-negative amounts) — keep them in sync. Shifts reference jobs with `ON DELETE CASCADE`, so deleting a job deletes its shifts; the frontend refetches shifts after a job delete.
- CORS origins are hardcoded in `main.py` (localhost:5173 and the Vercel domain); add new frontend origins there.
- `frontend/src/api.js` holds all fetch calls to the backend. `App.jsx` composes `WeekBoard` (weekly grid), `HustleFab`/`HustleActions` (action menu), and portal modals (`AddShiftPortal`, `ManageHustlesPortal`), each with a sibling CSS file.
- Theming: all colors are CSS variables in `frontend/src/index.css` (`:root[data-theme="dark"|"light"]`); components must use them, never hardcode colors. `index.html` sets `data-theme` before first paint, `theme.js` holds the logic (saved choice > OS setting, View Transitions reveal with an ink-blob mask; `REVEAL_STYLE` switches back to a circle), and `ThemeToggle.jsx` is the header button. Job colors are stored in the DB and are the one exception.
- Root-level `server.js`/`package.json` are a leftover Express CORS snippet and not part of the running app.

## Schema changes

- Every change is a `backend/migrations/NNN_description.sql` file plus the matching `schema.sql` update and a row in the log in `backend/migrations/README.md` (tests enforce all three). Read that README for the convention and the dev-then-prod workflow.
- Drift check (from `backend/`, needs the Docker test DB running): `python schema_check.py --target-env DATABASE_URL` compares dev with `schema.sql`; for prod, `python schema_check.py --print-sql`, run the query in the prod Supabase SQL editor, save the JSON to `backend/snapshots/prod.json` (git-ignored), then `python schema_check.py --snapshot-file snapshots/prod.json`. Read-only; exit code 1 means drift.

## Conventions

Commits reference GitHub issues, e.g. `Wire job edits to PUT /jobs endpoints (Closes #18)`.

## Rules
1. **Secrets:** Never read, edit, print, or commit `.env` or any file containing keys or passwords. If a task needs a secret, ask me.

2. **Plan first:** Before editing code, explain the plan in a few bullets and wait for my approval. Keep each change small enough to review in one sitting.

3. **Prove it works:** Every code change adds or updates a pytest test. Run the tests before saying a task is done, and show me the result.Frontend: run npm run lint before finishing.

4. **Database:** Never run SQL against Supabase or change `schema.sql` without my approval. Schema changes must be applied manually by me.

### Environments
- Local `.env` → `weekly-hustle-dev` Supabase project. Never point local at prod.
- Prod `DATABASE_URL` lives only in the backend host's environment settings.
- Schema changes: apply to dev first, verify, then prod (with my approval).  