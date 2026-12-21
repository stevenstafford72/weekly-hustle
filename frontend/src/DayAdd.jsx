import { useEffect, useRef, useState } from "react";
import "./AddShiftPortal.css"; // shared form look: .shift-input, .shift-label, .shift-save-btn ...
import "./DayAdd.css";
import { getLastShift } from "./api";
import { NEW_JOB_PAY_TYPES, addShift, addedMessage, prefillFromLast, validateNewJob } from "./dayLane";
import { sortJobs } from "./hustleColor";
import {
  DAY,
  DEFAULT_LENGTH,
  DEFAULT_START,
  LENGTH_OPTIONS,
  START_OPTIONS,
  formatClock,
  formatLength,
} from "./timePicker";

/*
  The faint + under a day's cards. Opening it shows a small pop-up in the same
  lane; the day is already known, so the app never asks for it.

  The open day lives in WeekBoard (`open`), so only one pop-up is open at a
  time. The panel is mounted only while open, so it starts fresh every time.
*/

export default function DayAdd({ dateStr, dayLabel, jobs, open, onOpen, onClose, onCreateShift, onCreateJob, onAdded }) {
  if (!open) {
    return (
      <div className="day-add">
        <button type="button" className="day-add-btn" onClick={onOpen} aria-label={`Add to ${dayLabel}`}>
          +
        </button>
      </div>
    );
  }

  return (
    <div className="day-add">
      <Panel
        dateStr={dateStr}
        dayLabel={dayLabel}
        jobs={jobs}
        onClose={onClose}
        onCreateShift={onCreateShift}
        onCreateJob={onCreateJob}
        onAdded={onAdded}
      />
    </div>
  );
}

function Panel({ dateStr, dayLabel, jobs, onClose, onCreateShift, onCreateJob, onAdded }) {
  const [step, setStep] = useState("job"); // "job" | "newjob" | "hours"
  const [job, setJob] = useState(null); // a saved job, picked or created by an earlier try
  const [isNewJob, setIsNewJob] = useState(false); // where Back goes from the hours step
  const [draft, setDraft] = useState({ name: "", payType: "hourly", rate: "" });
  const [startMin, setStartMin] = useState(DEFAULT_START);
  // Length is the source of truth; end time is derived (same as Add shift)
  const [length, setLength] = useState(DEFAULT_LENGTH);
  const [note, setNote] = useState(""); // where the suggested hours came from
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const panelRef = useRef(null);
  // The lookup answers late; it must not overwrite hours the user already changed,
  // or an answer for a job they have since left
  const edited = useRef(false);
  const lookup = useRef(0);

  // Focus moves into the pop-up when it opens and on every step
  useEffect(() => {
    panelRef.current?.querySelector("button, input, select")?.focus();
  }, [step]);

  // Escape or a click outside closes it (not while saving)
  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape" && !saving) onClose();
    }
    function handleDown(e) {
      if (!saving && panelRef.current && !panelRef.current.contains(e.target)) onClose();
    }
    document.addEventListener("keydown", handleKey);
    document.addEventListener("pointerdown", handleDown);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("pointerdown", handleDown);
    };
  }, [saving, onClose]);

  const pay = NEW_JOB_PAY_TYPES.find((p) => p.value === draft.payType);
  const jobName = job?.name ?? draft.name.trim();

  function pickJob(picked) {
    setJob(picked);
    setIsNewJob(false);
    setError("");
    setNote("");
    setStartMin(DEFAULT_START);
    setLength(DEFAULT_LENGTH);
    edited.current = false;
    setStep("hours");

    // Suggest the hours from the last same weekday. If the lookup fails, the
    // 9-to-5 default stays: it must never block adding a shift.
    const mine = ++lookup.current;
    getLastShift(picked.id, dateStr)
      .then((last) => {
        if (mine !== lookup.current || edited.current) return;
        const suggestion = prefillFromLast(last, dateStr);
        setStartMin(suggestion.startMin);
        setLength(suggestion.length);
        setNote(suggestion.note);
      })
      .catch(() => {});
  }

  function startNewJob(name) {
    setJob(null);
    setIsNewJob(true);
    lookup.current++; // ignore a lookup still on its way for the job just left
    setNote("");
    setDraft((prev) => ({ ...prev, name }));
    setError("");
    setStep("newjob");
  }

  function finishNewJob(e) {
    e.preventDefault();
    const problem = validateNewJob(draft);
    if (problem) return setError(problem);
    setError("");
    setStep("hours");
  }

  async function handleAdd() {
    setSaving(true);
    setError("");
    try {
      const { job: saved, shift } = await addShift({
        existingJob: job,
        draft,
        jobs,
        dateStr,
        startMin,
        length,
        onCreateJob,
        onCreateShift,
        onJobCreated: setJob, // a retry after a failed shift reuses it
      });
      onAdded({ message: addedMessage(saved.name, startMin, length), shiftId: shift.id });
      onClose();
    } catch (err) {
      // Hours stay as they are, so the user can just press Add again
      setError(err.message || "Couldn't save the shift. Try again.");
      setSaving(false);
    }
  }

  return (
    <div className="day-add-panel" ref={panelRef} role="dialog" aria-label={`Add to ${dayLabel}`}>
      {step === "job" && <JobStep jobs={jobs} onPick={pickJob} onNew={startNewJob} onClose={onClose} />}

      {step === "newjob" && (
        <form className="day-add-form" onSubmit={finishNewJob} noValidate>
          <p className="day-add-title">New job</p>
          <input
            className="shift-input"
            aria-label="Job name"
            placeholder="e.g. DoorDash"
            maxLength={60}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
          <div className="day-add-seg" role="radiogroup" aria-label="Pay type">
            {NEW_JOB_PAY_TYPES.map((p) => (
              <button
                key={p.value}
                type="button"
                role="radio"
                aria-checked={draft.payType === p.value}
                className={`day-add-seg-btn${draft.payType === p.value ? " is-active" : ""}`}
                onClick={() => setDraft({ ...draft, payType: p.value })}
              >
                {p.label}
              </button>
            ))}
          </div>
          <label className="day-add-money">
            <span aria-hidden="true">$</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              aria-label={`${pay.rateLabel} (optional)`}
              placeholder={pay.placeholder}
              value={draft.rate}
              onChange={(e) => setDraft({ ...draft, rate: e.target.value })}
            />
            <span aria-hidden="true">{pay.suffix}</span>
          </label>
          {error && (
            <div className="shift-form-error" role="alert">
              {error}
            </div>
          )}
          <div className="day-add-actions">
            <button type="button" className="shift-cancel-btn" onClick={() => setStep("job")}>
              Back
            </button>
            <button type="submit" className="shift-save-btn">
              Next
            </button>
          </div>
        </form>
      )}

      {step === "hours" && (
        <div className="day-add-form">
          <p className="day-add-title">{jobName}</p>
          <div className="day-add-field">
            <label htmlFor={`day-add-start-${dateStr}`} className="shift-label">
              Start
            </label>
            <select
              id={`day-add-start-${dateStr}`}
              className="shift-input"
              value={startMin}
              onChange={(e) => {
                edited.current = true;
                setStartMin(Number(e.target.value));
              }}
              disabled={saving}
            >
              {START_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {formatClock(m)}
                </option>
              ))}
            </select>
          </div>
          <div className="day-add-field">
            <label htmlFor={`day-add-end-${dateStr}`} className="shift-label">
              End <span className="day-add-length">{formatLength(length)}</span>
            </label>
            <select
              id={`day-add-end-${dateStr}`}
              className="shift-input"
              value={length}
              onChange={(e) => {
                edited.current = true;
                setLength(Number(e.target.value));
              }}
              disabled={saving}
            >
              {LENGTH_OPTIONS.map((len) => (
                <option key={len} value={len}>
                  {formatClock(startMin + len)}
                  {startMin + len >= DAY ? " (+1 day)" : ""}
                </option>
              ))}
            </select>
          </div>
          {note && <p className="day-add-note">{note}</p>}
          {error && (
            <div className="shift-form-error" role="alert">
              {error}
            </div>
          )}
          <div className="day-add-actions">
            <button
              type="button"
              className="shift-cancel-btn"
              onClick={() => setStep(isNewJob ? "newjob" : "job")}
              disabled={saving}
            >
              Back
            </button>
            <button type="button" className="shift-save-btn" onClick={handleAdd} disabled={saving}>
              {saving ? "Adding..." : "Add"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function JobStep({ jobs, onPick, onNew, onClose }) {
  const [name, setName] = useState("");

  function handleNew(e) {
    e.preventDefault();
    onNew(name);
  }

  return (
    <div className="day-add-form">
      <p className="day-add-title">Add a shift</p>
      {jobs.length > 0 && (
        <ul className="day-add-jobs">
          {sortJobs(jobs).map((j) => (
            <li key={j.id}>
              <button type="button" className="day-add-job" onClick={() => onPick(j)}>
                <span
                  className="day-add-dot"
                  style={{ "--dot": j.color || "var(--text-faint)" }}
                  aria-hidden="true"
                />
                <span className="day-add-job-name">{j.name}</span>
                {j.pay_type === "salary" && <span className="day-add-pill">Salary</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="day-add-new" onSubmit={handleNew}>
        <input
          className="shift-input"
          aria-label="New job name"
          placeholder="New job…"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="shift-chip" disabled={!name.trim()}>
          Add
        </button>
      </form>
      <button type="button" className="day-add-cancel" onClick={onClose}>
        Cancel
      </button>
    </div>
  );
}
