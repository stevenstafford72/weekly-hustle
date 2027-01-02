# Weekly Hustle

[![Playwright Tests](https://github.com/stevenstafford72/weekly-hustle/actions/workflows/playwright.yml/badge.svg)](https://github.com/stevenstafford72/weekly-hustle/actions/workflows/playwright.yml)

A weekly planner and earnings tracker for people juggling more than one job.

**[Live app](https://weekly-hustle-chi.vercel.app/)**

## Why I built it

I was juggling a full-time job, a part-time job, school and family responsibilities. Planning a week, deciding which days to pick up work and estimating what I would earn was a constant scramble. The apps I found were too complicated, or didn't combine flexible income tracking with a weekly schedule.

I use this project to solve that problem for myself, and to practice and show my QA engineering work.

## Features

- Monday to Sunday view of shifts and events
- Hourly, salary and per-gig jobs, with tips
- Weekly schedules that fill in shifts ahead of time
- Projected weekly earnings, paydays and what you actually took home
- Time and earnings reports
- Email sign-in, with each user's data kept separate
- Light and dark themes, on desktop and phone

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, Vite |
| Backend | FastAPI (Python), raw SQL with psycopg |
| Database and auth | PostgreSQL and Supabase Auth |
| Hosting | Vercel (frontend) |

## Quality and testing

| Layer | Tool | What it checks | Where it runs |
| --- | --- | --- | --- |
| Frontend unit and component | Vitest | UI behavior, money and date logic | Locally and GitHub Actions |
| Frontend lint and build | ESLint, Vite | Code rules and a clean production build | Locally and GitHub Actions |
| Backend unit | pytest | Pay and schedule math, models, token checks | Locally and GitHub Actions |
| API integration | pytest + PostgreSQL in Docker | Endpoints, user data isolation, migrations | Locally and GitHub Actions |
| API auth and health | Bruno (`backend/api-tests`) | Every endpoint returns 401 without sign-in; server, speed and database are up; test-user login | Locally |
| Schema drift | `schema_check.py` | The dev database matches `schema.sql` | GitHub Actions (nightly and on schema changes) |
| End to end (UI) | Playwright, TypeScript | Sign-in page loads on the live site | GitHub Actions |
| API | Playwright, TypeScript | `GET /jobs` without sign-in returns 401 | GitHub Actions |

On every push and pull request to `main` and `dev`, GitHub Actions runs the backend tests (pytest unit, then integration on a throwaway PostgreSQL service) and the frontend checks (lint, Vitest, build). Playwright runs last, in Chromium and Firefox, only if both pass.

### Next

- Run the Bruno checks that need no sign-in in GitHub Actions
- Ownership checks: one user cannot read or change another user's data
- Signed-in API tests in CI (needs database changes shipped from Git, #114)
- Prod schema drift check (#118)
- Test plan, bug reports and exploratory testing
- Performance testing

## Run the tests

```bash
# Frontend
cd frontend && npm test

# Backend
cd backend
pip install -r requirements-dev.txt
pytest -m unit
docker compose -f docker-compose.test.yml up -d --wait
pytest -m integration   # needs TEST_DATABASE_URL in .env

# End to end (from the repo root, with the backend running)
npm ci
npx playwright install
npx playwright test
```
