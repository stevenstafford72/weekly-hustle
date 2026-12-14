from datetime import date, time
import os
from typing import Literal
from fastapi.middleware.cors import CORSMiddleware
from fastapi import HTTPException

from psycopg.rows import dict_row

import psycopg
from psycopg.rows import dict_row
from dotenv import load_dotenv
from fastapi import FastAPI
from pydantic import BaseModel, Field, model_validator
from decimal import Decimal

load_dotenv()
DATABASE_URL = os.getenv("DATABASE_URL")

app = FastAPI(title="Weekly Hustle")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "https://weekly-hustle-chi.vercel.app"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_conn():
       return psycopg.connect(DATABASE_URL, row_factory=dict_row)

class JobCreate(BaseModel):
    name: str
    is_hustle: bool = True
    job_type: str = 'other'
    pay_type: Literal["salary", "hourly", "per_gig"]
    hourly_rate: Decimal | None = Field(default=None, ge=0)
    gets_tips: bool = False
    color: str | None = None
    notes: str = ""

class Job(JobCreate):
    id: int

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




@app.get("/")
def root():
    return {"message": "Weekly Hustle is alive"}


@app.get("/db-check")
def db_check():
    with get_conn() as conn:
        result = conn.execute("SELECT version() AS version;").fetchone()
    return {"postgres": result["version"]}


@app.post("/jobs", response_model=Job, status_code=201)
def create_job(job: JobCreate):
    with get_conn() as conn:
        row = conn.execute(
            """
            INSERT INTO jobs (name, is_hustle, pay_type, hourly_rate, gets_tips, color, notes)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING id, name, is_hustle, pay_type, hourly_rate, gets_tips, color, notes
            """,
            (job.name, job.is_hustle, job.pay_type, job.hourly_rate, job.gets_tips, job.color, job.notes),
        ).fetchone()
    return row

@app.put("/jobs/{job_id}", response_model=Job, status_code=200)
def update_job(job_id: int, job: JobCreate):
    with get_conn() as conn:
        row = conn.execute(
            """
            UPDATE jobs
            Set name = %s, is_hustle = %s, pay_type = %s, hourly_rate = %s, get_tips = %s, color = %s, notes = %s
            WHERE id = %s 
            RETURNING id, name, is_hustle, pay_type, hourly_rate
            """,
            (job.name, job.is_hustle, job.pay_type, job.hourly_rate, job_id),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return row


@app.get("/jobs", response_model=list[Job])
def list_jobs():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, name, is_hustle, pay_type, hourly_rate FROM jobs ORDER BY id"
        ).fetchall()
    return rows


@app.delete("/jobs/{job_id}", status_code=200)
def delete_job(job_id: int):
    with get_conn() as conn:
        row = conn.execute(
            "DELETE FROM jobs WHERE id = %s RETURNING id",
            (job_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Job not found")
        return {"deleted": row["id"]}



@app.post("/shifts", response_model=Shift, status_code=201)
def create_shift(shift: ShiftCreate):
    with get_conn() as conn:
        row = conn.execute(
            """
            INSERT INTO shifts (job_id, shift_date, start_time, end_time, planned_minutes, actual_minutes, pay_amount, tips, status)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id, job_id, shift_date, start_time, end_time, planned_minutes, actual_minutes, pay_amount, tips, status
            """, 
            (shift.job_id, shift.shift_date, shift.start_time, shift.end_time, shift.planned_minutes, shift.actual_minutes, shift.pay_amount, shift.tips, shift.status)
        ).fetchone()
    return row

@app.get("/weekly-shifts")
def list_weekly_shifts(start: date, end: date):
    with get_conn() as conn:

        rows = conn.execute(
            """
            SELECT s.id,
                   j.name AS job_name,
                   s.shift_date,
                   s.start_time,
                   s.end_time,
                   s.planned_minutes,
                   ROUND(COALESCE(s.pay_amount, j.hourly_rate * s.planned_minutes / 60), 2) AS pay
            FROM shifts s
            JOIN jobs j ON j.id = s.job_id
            WHERE s.shift_date BETWEEN %s AND %s
            ORDER BY s.shift_date, s.start_time
            """,
            (start, end),
        ).fetchall()
    return rows


@app.get("/shifts", response_model=list[Shift])
def list_shifts():
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT * from shifts;
            """,
        ).fetchall()
    return rows

@app.delete("/shifts/{shift_id}")
def delete_shift(shift_id: int):
    with get_conn() as conn: 
        row = conn.execute(
            "DELETE FROM shifts WHERE id = %s RETURNING id", 
            (shift_id,),   
        ).fetchone()
        return row



