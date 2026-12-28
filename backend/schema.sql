CREATE TABLE jobs (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    pay_type TEXT NOT NULL CHECK (pay_type IN ('salary', 'hourly', 'per_gig')),
    hourly_rate DECIMAL(10,2) CHECK (hourly_rate >= 0),
    salary_amount NUMERIC(12,2) CONSTRAINT jobs_salary_amount_check CHECK (salary_amount >= 0),
    job_type TEXT DEFAULT 'other',
    job_type_detail TEXT,
    gets_tips BOOLEAN NOT NULL DEFAULT FALSE,
    color TEXT,
    notes TEXT DEFAULT '',
    usual_start TIME,
    usual_end TIME,
    work_days SMALLINT[] NOT NULL DEFAULT '{}',
    schedule_filled_until DATE,
    pay_frequency TEXT,
    last_payday DATE,
    check_take_home NUMERIC(12,2),
    check_gross NUMERIC(12,2),
    tips_paid TEXT NOT NULL DEFAULT 'none',
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT jobs_usual_hours_pair_check CHECK ((usual_start IS NULL) = (usual_end IS NULL)),
    CONSTRAINT jobs_usual_hours_differ_check CHECK (usual_start <> usual_end),
    CONSTRAINT jobs_work_days_check CHECK (work_days <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::smallint[]),
    CONSTRAINT jobs_work_days_need_hours_check CHECK (cardinality(work_days) = 0 OR usual_start IS NOT NULL),
    CONSTRAINT jobs_pay_frequency_check CHECK (pay_frequency IN ('per_shift', 'weekly', 'biweekly', 'semimonthly', 'monthly')),
    CONSTRAINT jobs_last_payday_check CHECK (
        (pay_frequency IS NULL AND last_payday IS NULL)
        OR (pay_frequency = 'per_shift' AND last_payday IS NULL)
        OR (pay_frequency IN ('weekly', 'biweekly', 'semimonthly', 'monthly') AND last_payday IS NOT NULL)
    ),
    CONSTRAINT jobs_check_amounts_check CHECK (check_take_home >= 0 AND check_gross >= 0),
    CONSTRAINT jobs_check_needs_payday_check CHECK ((check_take_home IS NULL AND check_gross IS NULL) OR last_payday IS NOT NULL),
    CONSTRAINT jobs_tips_paid_check CHECK (tips_paid IN ('none', 'cash', 'check'))
);


CREATE TABLE shifts (
    id SERIAL PRIMARY KEY,
    job_id INT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    shift_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    planned_minutes INT NOT NULL CHECK (planned_minutes > 0),
    actual_minutes INT CHECK (actual_minutes >= 0),
    pay_amount DECIMAL(10,2) CHECK (pay_amount >= 0),
    tips DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (tips >= 0),
    status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'completed', 'cancelled')),
    auto_generated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((start_time IS NULL) = (end_time IS NULL))
);


-- What the user entered for a payday (the dates themselves are worked out from
-- jobs.last_payday). Belongs to its job, like shifts.
CREATE TABLE paydays (
    id SERIAL PRIMARY KEY,
    job_id INT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    pay_date DATE NOT NULL,
    take_home NUMERIC(12,2) NOT NULL CHECK (take_home >= 0),
    gross NUMERIC(12,2) CHECK (gross >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT paydays_job_date_key UNIQUE (job_id, pay_date)
);


CREATE TABLE events (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL CHECK (length(btrim(title)) > 0),
    event_date DATE NOT NULL,
    start_time TIME NOT NULL,
    planned_minutes INT NOT NULL CHECK (planned_minutes > 0),
    color TEXT,
    notes TEXT NOT NULL DEFAULT '',
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX events_event_date_idx ON events (event_date);
CREATE INDEX jobs_user_id_idx ON jobs (user_id);
CREATE INDEX events_user_id_event_date_idx ON events (user_id, event_date);

-- Row level security with no policies: the Supabase Data API can read nothing.
-- The backend connects as the table owner and is not affected. Not covered by
-- schema_check.py; check the "RLS enabled" badge in the Supabase table editor.
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE paydays ENABLE ROW LEVEL SECURITY;
