-- Issue #19: persist job color, type, tips and notes.
-- Idempotent: safe to run on a DB that already has some of these columns.
-- Apply manually: dev Supabase first, verify, then prod.
-- Existing rows keep all data; gets_tips becomes FALSE, job_type 'other', notes ''.
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS color TEXT;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS job_type TEXT DEFAULT 'other';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS gets_tips BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
