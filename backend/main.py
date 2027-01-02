from datetime import date, time, timedelta
from decimal import Decimal
import os
from typing import Annotated, Literal
from uuid import UUID

import jwt
import psycopg
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.middleware.cors import CORSMiddleware
from psycopg import sql
from psycopg.rows import dict_row
from pydantic import BaseModel, Field, field_validator, model_validator

from pay import LOOKBACK_DAYS, week_summary
from paydays import paydays_between
from schedule import SCHEDULE_WEEKS, schedule_dates, shift_minutes

load_dotenv()

app = FastAPI(title="Weekly Hustle")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "https://weekly-hustle-chi.vercel.app"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    """Yield one DB connection per request; commit on success, roll back on error.

    Handlers receive it via `DbConn`. Tests replace this function through
    `app.dependency_overrides` to point the API at the test database.
    DATABASE_URL is read per request, not at import time.
    """
    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
        yield conn


# scope="function": commit before the response is sent, so a client never gets a
# 201 for a write that then fails to commit.
DbConn = Annotated[psycopg.Connection, Depends(get_db, scope="function")]


# --- Authentication ------------------------------------------------------------
# The browser signs in with Supabase and sends its access token (a JWT) as
# "Authorization: Bearer ...". We verify it against Supabase's public signing keys
# (JWKS), so the backend holds no secret. SUPABASE_URL is read per request.

_bearer = HTTPBearer(auto_error=False)
_jwks_clients: dict[str, jwt.PyJWKClient] = {}


def _unauthorized(detail: str = "Not signed in") -> HTTPException:
    return HTTPException(status_code=401, detail=detail, headers={"WWW-Authenticate": "Bearer"})


def _signing_key(token: str, supabase_url: str):
    """The public key that signed `token`. Tests replace this to avoid the network."""
    client = _jwks_clients.setdefault(
        supabase_url, jwt.PyJWKClient(f"{supabase_url}/auth/v1/.well-known/jwks.json")
    )
    return client.get_signing_key_from_jwt(token).key


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> UUID:
    """The signed-in user's id from the Bearer token; 401 if missing or invalid.

    Tests replace this function through `app.dependency_overrides`.
    """
    if credentials is None:
        raise _unauthorized()
    supabase_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    if not supabase_url:
        # Fail closed: without it no token can be checked.
        raise HTTPException(status_code=500, detail="Authentication is not configured")
    try:
        key = _signing_key(credentials.credentials, supabase_url)
        claims = jwt.decode(
            credentials.credentials,
            key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=f"{supabase_url}/auth/v1",
            options={"require": ["exp", "sub"]},
        )
        return UUID(claims["sub"])
    except jwt.PyJWKClientConnectionError:
        raise HTTPException(status_code=503, detail="Could not reach the sign-in service")
    except (jwt.PyJWTError, ValueError):
        raise _unauthorized("Invalid or expired token")


CurrentUser = Annotated[UUID, Depends(get_current_user)]


class JobCreate(BaseModel):
    name: str
    job_type: str = 'other'
    pay_type: Literal["salary", "hourly", "per_gig"]
    # Hourly: the rate. Per shift: an optional guess of what an hour earns.
    hourly_rate: Decimal | None = Field(default=None, ge=0)
    # Salary: the yearly amount (own column; used to live in hourly_rate)
    salary_amount: Decimal | None = Field(default=None, ge=0)
    # What "Other" type of work is, in the user's words
    job_type_detail: str | None = Field(default=None, max_length=60)
    gets_tips: bool = False
    color: str | None = None
    notes: str = ""
    # A salary job's usual hours: one tap adds a shift with them. Both or neither.
    usual_start: time | None = None
    usual_end: time | None = None
    # The days of the week this job is worked, Monday = 0 ... Sunday = 6. With usual
    # hours, the app creates real shifts for them (see /schedule/fill).
    work_days: list[int] = Field(default_factory=list)

    # How this job pays. "per_shift" = paid out at the end of each shift, so there are
    # no paydays; the others need the last payday, and every other payday is counted
    # from it, forwards and backwards (see paydays.py).
    pay_frequency: Literal["per_shift", "weekly", "biweekly", "semimonthly", "monthly"] | None = None
    last_payday: date | None = None
    # What the user took home on the last payday, and the check before deductions
    # (optional). Used to estimate the next checks.
    check_take_home: Decimal | None = Field(default=None, ge=0)
    check_gross: Decimal | None = Field(default=None, ge=0)
    # Tips: none, cash (paid out each shift) or on the paycheck. gets_tips is the
    # same fact as a yes/no and is kept in step with it.
    tips_paid: Literal["none", "cash", "check"] = "none"

    @model_validator(mode="after")
    def _payday_fields(self):
        # Mirrors schema.sql: jobs_last_payday_check, jobs_check_needs_payday_check
        if self.pay_frequency in ("weekly", "biweekly", "semimonthly", "monthly"):
            if self.last_payday is None:
                raise ValueError("last_payday is needed when the job is paid on a schedule")
        elif self.last_payday is not None:
            raise ValueError("last_payday only goes with a weekly, bi-weekly, semi-monthly or monthly pay schedule")
        if self.last_payday is None:
            self.check_take_home = None
            self.check_gross = None
        # an older client that only sends gets_tips means cash tips
        if self.tips_paid == "none" and self.gets_tips:
            self.tips_paid = "cash"
        self.gets_tips = self.tips_paid != "none"
        return self

    @field_validator("work_days")
    @classmethod
    def _valid_work_days(cls, days):
        # Mirrors schema.sql: jobs_work_days_check. Duplicates collapse, order is stable.
        if any(d < 0 or d > 6 for d in days):
            raise ValueError("work_days must be numbers 0 (Monday) to 6 (Sunday)")
        return sorted(set(days))

    @field_validator("job_type_detail", mode="before")
    @classmethod
    def _strip_detail(cls, value):
        # blank means "not given"
        return (value.strip() or None) if isinstance(value, str) else value

    # A job has the one amount that fits its pay type: yearly salary, or an hourly rate
    @model_validator(mode="after")
    def _amount_fits_pay_type(self):
        if self.pay_type == "salary":
            self.hourly_rate = None
        else:
            self.salary_amount = None
        return self

    # Mirrors schema.sql: jobs_usual_hours_pair_check, jobs_usual_hours_differ_check
    # and jobs_work_days_need_hours_check
    @model_validator(mode="after")
    def _usual_hours(self):
        if (self.usual_start is None) != (self.usual_end is None):
            raise ValueError("usual_start and usual_end must both be set or both be empty")
        if self.usual_start is not None and self.usual_start == self.usual_end:
            raise ValueError("usual_start and usual_end must be different")
        if self.work_days and self.usual_start is None:
            raise ValueError("work_days needs usual_start and usual_end")
        return self

class Job(JobCreate):
    id: int

# Every jobs column the API returns. One list for INSERT/UPDATE RETURNING and SELECT,
# so an endpoint can't silently drop a column. A constant, never user input, so the
# f-strings that use it are not an injection risk.
JOB_COLUMNS = (
    "id, name, job_type, job_type_detail, pay_type, hourly_rate, salary_amount, "
    "gets_tips, color, notes, usual_start, usual_end, work_days, pay_frequency, last_payday, "
    "check_take_home, check_gross, tips_paid"
)

class ShiftCreate(BaseModel):
    job_id: int
    shift_date: date
    start_time: time | None = None
    end_time: time | None = None
    planned_minutes: int = Field(gt=0)
    actual_minutes: int | None = Field(default=None, ge=0)
    pay_amount: Decimal | None = Field(default=None, ge=0)
    tips: Decimal = Field(default=Decimal("0"), ge=0)
    status: Literal["planned", "completed", "cancelled"] = "planned"

    # Mirrors schema.sql: CHECK ((start_time IS NULL) = (end_time IS NULL))
    @model_validator(mode="after")
    def _start_and_end_time_together(self):
        if (self.start_time is None) != (self.end_time is None):
            raise ValueError("start_time and end_time must both be set or both be empty")
        return self


class Shift(ShiftCreate):
    id: int


# The columns PATCH /shifts/{id} may change. job_id is not one of them: a shift
# never moves to another job. Also the only names that ever reach the SQL below.
SHIFT_UPDATE_COLUMNS = (
    "shift_date", "start_time", "end_time", "planned_minutes",
    "actual_minutes", "pay_amount", "tips", "status",
)


class ShiftUpdate(BaseModel):
    """A partial change to a shift: only the fields sent are changed.

    Same constraints as ShiftCreate. A field sent as null is cleared, except the
    columns that are NOT NULL in schema.sql, which can't be cleared.
    """

    shift_date: date | None = None
    start_time: time | None = None
    end_time: time | None = None
    planned_minutes: int | None = Field(default=None, gt=0)
    actual_minutes: int | None = Field(default=None, ge=0)
    pay_amount: Decimal | None = Field(default=None, ge=0)
    tips: Decimal | None = Field(default=None, ge=0)
    status: Literal["planned", "completed", "cancelled"] | None = None

    @model_validator(mode="after")
    def _valid_change(self):
        sent = self.model_fields_set
        if not sent:
            raise ValueError("Send at least one field to change")
        for name in ("shift_date", "planned_minutes", "tips", "status"):
            if name in sent and getattr(self, name) is None:
                raise ValueError(f"{name} cannot be empty")
        # Mirrors schema.sql: CHECK ((start_time IS NULL) = (end_time IS NULL)).
        # The two change together, so a one-sided change can't break the pairing.
        if ("start_time" in sent) != ("end_time" in sent) or (self.start_time is None) != (self.end_time is None):
            raise ValueError("start_time and end_time must be changed together, both set or both empty")
        return self


class EventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    event_date: date
    start_time: time
    planned_minutes: int = Field(gt=0)
    color: str | None = None  # None = Plain
    notes: str = Field(default="", max_length=300)

    # Mirrors schema.sql: CHECK (length(btrim(title)) > 0). Strip first, so a
    # title of only spaces is rejected instead of stored.
    @field_validator("title", mode="before")
    @classmethod
    def _strip_title(cls, value):
        return value.strip() if isinstance(value, str) else value


class Event(EventCreate):
    id: int

# Every events column the API returns (a constant, never user input).
EVENT_COLUMNS = "id, title, event_date, start_time, planned_minutes, color, notes"




@app.get("/")
def root():
    return {"message": "Weekly Hustle is alive"}


@app.get("/db-check")
def db_check(conn: DbConn, user: CurrentUser):
    result = conn.execute("SELECT version() AS version;").fetchone()
    return {"postgres": result["version"]}


@app.post("/jobs", response_model=Job, status_code=201)
def create_job(job: JobCreate, conn: DbConn, user: CurrentUser):
    row = conn.execute(
        f"""
        INSERT INTO jobs (name, job_type, job_type_detail, pay_type, hourly_rate, salary_amount,
                          gets_tips, color, notes, usual_start, usual_end, work_days, pay_frequency, last_payday,
                          check_take_home, check_gross, tips_paid, user_id)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::smallint[], %s, %s, %s, %s, %s, %s)
        RETURNING {JOB_COLUMNS}
        """,
        (job.name, job.job_type, job.job_type_detail, job.pay_type, job.hourly_rate, job.salary_amount,
         job.gets_tips, job.color, job.notes, job.usual_start, job.usual_end, job.work_days, job.pay_frequency, job.last_payday,
         job.check_take_home, job.check_gross, job.tips_paid, user),
    ).fetchone()
    return row

@app.put("/jobs/{job_id}", response_model=Job, status_code=200)
def update_job(job_id: int, job: JobCreate, conn: DbConn, user: CurrentUser):
    row = conn.execute(
        f"""
        UPDATE jobs
        SET name = %s, job_type = %s, job_type_detail = %s, pay_type = %s, hourly_rate = %s,
            salary_amount = %s, gets_tips = %s, color = %s, notes = %s, usual_start = %s, usual_end = %s,
            -- A changed schedule is filled from scratch (/schedule/fill replaces its future
            -- generated shifts). A schedule that was just removed keeps its mark, so the
            -- next fill knows to clean up after it.
            schedule_filled_until = CASE
                WHEN cardinality(%s::smallint[]) > 0
                     AND (work_days, usual_start, usual_end) IS DISTINCT FROM (%s::smallint[], %s::time, %s::time)
                THEN NULL
                ELSE schedule_filled_until
            END,
            work_days = %s::smallint[], pay_frequency = %s, last_payday = %s,
            check_take_home = %s, check_gross = %s, tips_paid = %s
        WHERE id = %s AND user_id = %s
        RETURNING {JOB_COLUMNS}
        """,
        (job.name, job.job_type, job.job_type_detail, job.pay_type, job.hourly_rate, job.salary_amount,
         job.gets_tips, job.color, job.notes, job.usual_start, job.usual_end,
         job.work_days, job.work_days, job.usual_start, job.usual_end, job.work_days,
         job.pay_frequency, job.last_payday, job.check_take_home, job.check_gross, job.tips_paid,
         job_id, user),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return row


@app.get("/jobs", response_model=list[Job])
def list_jobs(conn: DbConn, user: CurrentUser):
    rows = conn.execute(f"SELECT {JOB_COLUMNS} FROM jobs WHERE user_id = %s ORDER BY id", (user,)).fetchall()
    return rows


class LastShift(BaseModel):
    shift_date: date
    start_time: time
    end_time: time
    planned_minutes: int


@app.get("/jobs/{job_id}/last-shift", response_model=LastShift | None)
def last_shift(job_id: int, before: date, conn: DbConn, user: CurrentUser):
    """The shift whose hours to suggest for `before` (the day being planned).

    Latest shift of this job on the same weekday as `before`; if there is none,
    the latest shift on any day. Only shifts before `before` count; cancelled
    shifts and shifts without a time are skipped. null when there is no history.
    """
    if conn.execute("SELECT 1 FROM jobs WHERE id = %s AND user_id = %s", (job_id, user)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return conn.execute(
        """
        SELECT shift_date, start_time, end_time, planned_minutes
        FROM shifts
        WHERE job_id = %s
          AND shift_date < %s::date
          AND status <> 'cancelled'
          AND start_time IS NOT NULL
        ORDER BY (EXTRACT(DOW FROM shift_date) = EXTRACT(DOW FROM %s::date)) DESC,
                 shift_date DESC, id DESC
        LIMIT 1
        """,
        (job_id, before, before),
    ).fetchone()


@app.delete("/jobs/{job_id}", status_code=200)
def delete_job(job_id: int, conn: DbConn, user: CurrentUser):
    row = conn.execute(
        "DELETE FROM jobs WHERE id = %s AND user_id = %s RETURNING id",
        (job_id, user),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return {"deleted": row["id"]}



@app.post("/shifts", response_model=Shift, status_code=201)
def create_shift(shift: ShiftCreate, conn: DbConn, user: CurrentUser):
    # A shift can only go on one of the user's own jobs (someone else's is a 404).
    if conn.execute("SELECT 1 FROM jobs WHERE id = %s AND user_id = %s", (shift.job_id, user)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Job not found")
    row = conn.execute(
        """
        INSERT INTO shifts (job_id, shift_date, start_time, end_time, planned_minutes, actual_minutes, pay_amount, tips, status)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        RETURNING id, job_id, shift_date, start_time, end_time, planned_minutes, actual_minutes, pay_amount, tips, status
        """,
        (shift.job_id, shift.shift_date, shift.start_time, shift.end_time, shift.planned_minutes, shift.actual_minutes, shift.pay_amount, shift.tips, shift.status)
    ).fetchone()
    return row

@app.post("/schedule/fill")
def fill_schedule(conn: DbConn, user: CurrentUser, today: date | None = None):
    """Create real shifts from each job's weekly schedule, nine weeks ahead of `today`.

    Called whenever the app opens or a week is shown, so the schedule is never
    behind. It only ever adds: a generated shift the user deleted stays deleted,
    because each job remembers how far it has been filled. When a job's schedule
    changed (or was removed), its future generated shifts are replaced first; shifts
    the user edited are theirs (auto_generated is false) and are never touched.
    `today` is the user's own date (the server's clock may be a day off).
    """
    today = today or date.today()
    target = today + timedelta(weeks=SCHEDULE_WEEKS)
    jobs = conn.execute(
        "SELECT id, work_days, usual_start, usual_end, schedule_filled_until FROM jobs WHERE user_id = %s",
        (user,),
    ).fetchall()

    created = 0
    for job in jobs:
        filled = job["schedule_filled_until"]
        if not job["work_days"]:
            if filled is not None:  # the schedule was removed: clean up after it
                conn.execute(
                    "DELETE FROM shifts WHERE job_id = %s AND auto_generated AND shift_date >= %s",
                    (job["id"], today),
                )
                conn.execute("UPDATE jobs SET schedule_filled_until = NULL WHERE id = %s", (job["id"],))
            continue

        if filled is None:  # new or changed schedule: replace what it made before
            conn.execute(
                "DELETE FROM shifts WHERE job_id = %s AND auto_generated AND shift_date >= %s",
                (job["id"], today),
            )
            first = today
        else:
            first = max(filled + timedelta(days=1), today)
        if first > target:
            continue

        dates = schedule_dates(job["work_days"], first, target)
        if dates:
            created += conn.execute(
                """
                INSERT INTO shifts (job_id, shift_date, start_time, end_time, planned_minutes, auto_generated)
                SELECT %s, t.day, %s, %s, %s, TRUE FROM unnest(%s::date[]) AS t(day)
                WHERE NOT EXISTS (
                    SELECT 1 FROM shifts s
                    WHERE s.job_id = %s AND s.shift_date = t.day AND s.start_time = %s
                )
                """,
                (job["id"], job["usual_start"], job["usual_end"],
                 shift_minutes(job["usual_start"], job["usual_end"]), dates, job["id"], job["usual_start"]),
            ).rowcount
        conn.execute("UPDATE jobs SET schedule_filled_until = %s WHERE id = %s", (target, job["id"]))
    return {"created": created}


@app.get("/weekly-summary")
def weekly_summary(start: date, end: date, conn: DbConn, user: CurrentUser, today: date | None = None):
    """The week's planned and made money for the earnings report.

    `today` is the user's own date (what counts as already worked); it defaults
    to the server's.
    """
    jobs = conn.execute(f"SELECT {JOB_COLUMNS} FROM jobs WHERE user_id = %s ORDER BY id", (user,)).fetchall()
    shifts = conn.execute(
        """
        SELECT s.job_id, s.shift_date, s.planned_minutes, s.actual_minutes, s.pay_amount, s.tips, s.status
        FROM shifts s JOIN jobs j ON j.id = s.job_id
        WHERE j.user_id = %s AND s.shift_date BETWEEN %s AND %s
        """,
        (user, start - timedelta(days=LOOKBACK_DAYS), end),
    ).fetchall()
    entries = conn.execute(
        """
        SELECT p.job_id, p.pay_date, p.take_home, p.gross
        FROM paydays p JOIN jobs j ON j.id = p.job_id
        WHERE j.user_id = %s
        """,
        (user,),
    ).fetchall()
    return week_summary(start, end, jobs, shifts, today or date.today(), entries)


class PaydayEntry(BaseModel):
    take_home: Decimal = Field(ge=0)
    gross: Decimal | None = Field(default=None, ge=0)


def _owned_scheduled_job(conn, job_id: int, pay_date: date, user):
    """The user's job, 404 if it isn't theirs; 422 if pay_date is not one of its paydays."""
    job = conn.execute(
        "SELECT id, pay_frequency, last_payday FROM jobs WHERE id = %s AND user_id = %s", (job_id, user)
    ).fetchone()
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    if job["last_payday"] is None or not paydays_between(job["pay_frequency"], job["last_payday"], pay_date, pay_date):
        raise HTTPException(status_code=422, detail="That date is not a payday of this job")
    return job


@app.put("/paydays/{job_id}/{pay_date}")
def save_payday(job_id: int, pay_date: date, entry: PaydayEntry, conn: DbConn, user: CurrentUser):
    """What the user took home on one payday (and the check before deductions, if known)."""
    _owned_scheduled_job(conn, job_id, pay_date, user)
    return conn.execute(
        """
        INSERT INTO paydays (job_id, pay_date, take_home, gross) VALUES (%s, %s, %s, %s)
        ON CONFLICT (job_id, pay_date) DO UPDATE SET take_home = EXCLUDED.take_home, gross = EXCLUDED.gross
        RETURNING job_id, pay_date, take_home, gross
        """,
        (job_id, pay_date, entry.take_home, entry.gross),
    ).fetchone()


@app.delete("/paydays/{job_id}/{pay_date}")
def clear_payday(job_id: int, pay_date: date, conn: DbConn, user: CurrentUser):
    """Forget what was entered for a payday; it goes back to the estimate."""
    if conn.execute("SELECT 1 FROM jobs WHERE id = %s AND user_id = %s", (job_id, user)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Job not found")
    conn.execute("DELETE FROM paydays WHERE job_id = %s AND pay_date = %s", (job_id, pay_date))
    return {"deleted": pay_date}


@app.get("/weekly-shifts")
def list_weekly_shifts(start: date, end: date, conn: DbConn, user: CurrentUser):
    rows = conn.execute(
        """
        SELECT s.id,
               s.job_id,
               j.name AS job_name,
               j.color AS job_color,
               j.pay_type,
               j.tips_paid,
               s.shift_date,
               s.start_time,
               s.end_time,
               s.planned_minutes,
               s.pay_amount,
               s.tips,
               s.status,
               ROUND(COALESCE(s.pay_amount, j.hourly_rate * s.planned_minutes / 60), 2) AS pay
        FROM shifts s
        JOIN jobs j ON j.id = s.job_id
        WHERE s.shift_date BETWEEN %s AND %s AND j.user_id = %s
        ORDER BY s.shift_date, s.start_time
        """,
        (start, end, user),
    ).fetchall()
    return rows


@app.get("/shifts", response_model=list[Shift])
def list_shifts(conn: DbConn, user: CurrentUser):
    rows = conn.execute(
        """
        SELECT s.* FROM shifts s JOIN jobs j ON j.id = s.job_id
        WHERE j.user_id = %s
        ORDER BY s.id
        """,
        (user,),
    ).fetchall()
    return rows

@app.delete("/shifts/{shift_id}")
def delete_shift(shift_id: int, conn: DbConn, user: CurrentUser):
    row = conn.execute(
        """
        DELETE FROM shifts s USING jobs j
        WHERE s.id = %s AND j.id = s.job_id AND j.user_id = %s
        RETURNING s.id
        """,
        (shift_id, user),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Shift not found")
    return {"deleted": row["id"]}


@app.patch("/shifts/{shift_id}", response_model=Shift)
def update_shift(shift_id: int, changes: ShiftUpdate, conn: DbConn, user: CurrentUser):
    values = changes.model_dump(exclude_unset=True)
    # Column names come from the model's own fields; this makes that explicit.
    assert set(values) <= set(SHIFT_UPDATE_COLUMNS)
    assignments = sql.SQL(", ").join(sql.SQL("{} = %s").format(sql.Identifier(column)) for column in values)
    # An edited shift is the user's own now: a changed weekly schedule must not replace it
    assignments = sql.SQL("{}, auto_generated = FALSE").format(assignments)
    # Joined to jobs so a shift is only found through its owner: someone else's is a 404.
    row = conn.execute(
        sql.SQL(
            """
            UPDATE shifts s SET {assignments}
            FROM jobs j
            WHERE s.id = %s AND j.id = s.job_id AND j.user_id = %s
            RETURNING s.id, s.job_id, s.shift_date, s.start_time, s.end_time, s.planned_minutes,
                      s.actual_minutes, s.pay_amount, s.tips, s.status
            """
        ).format(assignments=assignments),
        [*values.values(), shift_id, user],
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Shift not found")
    return row


@app.post("/events", response_model=Event, status_code=201)
def create_event(event: EventCreate, conn: DbConn, user: CurrentUser):
    row = conn.execute(
        f"""
        INSERT INTO events (title, event_date, start_time, planned_minutes, color, notes, user_id)
        VALUES (%s, %s, %s, %s, %s, %s, %s)
        RETURNING {EVENT_COLUMNS}
        """,
        (event.title, event.event_date, event.start_time, event.planned_minutes, event.color, event.notes, user),
    ).fetchone()
    return row


@app.get("/events", response_model=list[Event])
def list_events(start: date, end: date, conn: DbConn, user: CurrentUser):
    rows = conn.execute(
        f"""
        SELECT {EVENT_COLUMNS}
        FROM events
        WHERE event_date BETWEEN %s AND %s AND user_id = %s
        ORDER BY event_date, start_time, id
        """,
        (start, end, user),
    ).fetchall()
    return rows


@app.put("/events/{event_id}", response_model=Event)
def update_event(event_id: int, event: EventCreate, conn: DbConn, user: CurrentUser):
    row = conn.execute(
        f"""
        UPDATE events
        SET title = %s, event_date = %s, start_time = %s, planned_minutes = %s, color = %s, notes = %s
        WHERE id = %s AND user_id = %s
        RETURNING {EVENT_COLUMNS}
        """,
        (event.title, event.event_date, event.start_time, event.planned_minutes, event.color, event.notes, event_id, user),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return row


@app.delete("/events/{event_id}")
def delete_event(event_id: int, conn: DbConn, user: CurrentUser):
    row = conn.execute(
        "DELETE FROM events WHERE id = %s AND user_id = %s RETURNING id", (event_id, user)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return {"deleted": row["id"]}
