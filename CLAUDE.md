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
- Requires `VITE_API_URL` pointing at the backend, plus `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for sign-in (see `frontend/.env.example`; put real values in `.env.local`). The backend needs `SUPABASE_URL` in `.env`.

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
- CI (`.github/workflows/playwright.yml`) runs `backend-tests` (pytest unit, then integration on a Postgres 17 service), `frontend-tests` (lint, Vitest, build), then `playwright` last (`needs:` both). New test files in the existing folders run automatically; a new kind of test (new tool or folder) must also be added to the workflow. The Bruno collection in `backend/api-tests` is not in CI yet (ticket to follow). `schema-drift.yml` runs the dev drift check on schema changes, nightly and on demand (needs the `DEV_DATABASE_URL` repo secret; prod is deliberately not checked, #118).

## Architecture

- `backend/main.py` is the entire API: Pydantic models (`JobCreate`/`Job`, `ShiftCreate`/`Shift`) plus endpoints for `/jobs` (CRUD), `/shifts` (POST, `PATCH /shifts/{id}` for partial edits such as new hours, DELETE), `/weekly-shifts?start=&end=` (shifts in a date range for the board), `POST /schedule/fill?today=` (creates each job's weekly-schedule shifts nine weeks ahead, so next month is complete; `schedule.py` holds the date math), `GET /weekly-summary` (money + paydays for any date range: the week and the month views; `pay.py` pay math, `paydays.py` payday dates counted from `jobs.last_payday`) and `PUT/DELETE /paydays/{job_id}/{date}` (what the user took home on a payday), and `/db-check`. Each handler receives its connection through the `DbConn` dependency (`Depends(get_db)`, `dict_row` rows, commit before the response is sent); tests swap it with `app.dependency_overrides[get_db]`. `DATABASE_URL` is read per request, not at import.
- `backend/schema.sql` is the hand-maintained DB schema (no migrations tool); changes must also be applied manually in Supabase, as numbered files in `backend/migrations/` (see Schema changes below). Pydantic field constraints mirror the SQL `CHECK` constraints (`pay_type`, `status`, non-negative amounts) — keep them in sync. Shifts reference jobs with `ON DELETE CASCADE`, so deleting a job deletes its shifts; the frontend refetches shifts after a job delete.
- CORS origins are hardcoded in `main.py` (localhost:5173 and the Vercel domain); add new frontend origins there.
- `frontend/src/api.js` holds all fetch calls to the backend. `App.jsx` composes `WeekBoard` (weekly grid; each day lane ends in `DayAdd`, the + pop-up that adds a shift or an event, with `UndoToast`; tapping a card opens `CardPanel` to change its hours or remove it; on phones (600px, the one phone breakpoint) the board is a day strip with one day shown), `SettingsMenu` (gear in the header; opens `ManageHustlesPortal`), each with a sibling CSS file. The header tabs switch between that week view and `MonthView` ("Monthly Hustle": `MonthCalendar`: a dot per job and event, a line for salary jobs, a money mark on paydays; math in `month.js`); both show the same `EarningsReport` and `TimeReport` rings (`period` = week or month), each with a `PillNav`. `AddShiftPortal` is no longer reachable from the UI.
- Theming: all colors are CSS variables in `frontend/src/index.css` (`:root[data-theme="dark"|"light"]`); components must use them, never hardcode colors. `index.html` sets `data-theme` before first paint, `theme.js` holds the logic (saved choice > OS setting, View Transitions reveal with an ink-blob mask; `REVEAL_STYLE` switches back to a circle), and `ThemeToggle.jsx` is the header button. Job colors are stored in the DB and are the one exception.

## Auth

- Sign-in is Supabase Auth. The browser sends its access token as `Authorization: Bearer ...`; `get_current_user` in `backend/main.py` verifies it against the project's public keys (`SUPABASE_URL` + `/auth/v1/.well-known/jwks.json`, no secret on the backend) and returns the user's UUID. Missing or bad token = 401. Every endpoint except `/` takes `user: CurrentUser` and scopes its SQL to `user_id` (shifts through their job). Someone else's row is a 404, never a 403.
- `jobs.user_id` and `events.user_id` point at `auth.users`; shifts belong to their job. Row level security is on for all three tables with no policies, so the Supabase Data API reads nothing; the backend connects as the table owner. New tables need the same.
- Frontend: `main.jsx` wraps `App` in `AuthGate` (loading → `LoginPage` → app). `supabase.js` is the one client (null if the keys are missing). Every backend call goes through `request()` in `api.js`, which adds the Bearer token and signs out on a 401. Sign out and the account email live in `SettingsMenu`.
- Tests: `client` overrides `get_current_user` (signed in as `USER_A`; change `signed_in["user"]` to act as `USER_B`); `anonymous_client` uses the real check. `tests/auth_stub.py` creates a stand-in `auth.users` in the Docker test DB. `tests/unit/test_auth.py` covers the real token check with locally signed tokens.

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