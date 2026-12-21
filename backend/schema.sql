CREATE TABLE jobs (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    pay_type TEXT NOT NULL CHECK (pay_type IN ('salary', 'hourly', 'per_gig')),
    hourly_rate DECIMAL(10,2) CHECK (hourly_rate >= 0),
    job_type TEXT DEFAULT 'other',
    gets_tips BOOLEAN NOT NULL DEFAULT FALSE,
    color TEXT,
    notes TEXT DEFAULT '',
    usual_start TIME,
    usual_end TIME,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT jobs_usual_hours_pair_check CHECK ((usual_start IS NULL) = (usual_end IS NULL)),
    CONSTRAINT jobs_usual_hours_differ_check CHECK (usual_start <> usual_end)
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
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((start_time IS NULL) = (end_time IS NULL))
);


CREATE TABLE events (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL CHECK (length(btrim(title)) > 0),
    event_date DATE NOT NULL,
    start_time TIME NOT NULL,
    planned_minutes INT NOT NULL CHECK (planned_minutes > 0),
    color TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX events_event_date_idx ON events (event_date);
