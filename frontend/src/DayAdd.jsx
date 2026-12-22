import { useEffect, useRef, useState } from "react";
import "./AddShiftPortal.css"; // shared form look: .shift-input, .shift-label, .shift-save-btn ...
import "./DayAdd.css";
import { getLastShift } from "./api";
import { oneTapHours } from "./usualHours";
import {
  NEW_JOB_PAY_TYPES,
  addShift,
  addedMessage,
  eventPayload,
  prefillFromLast,
  validateEvent,
  validateNewJob,
} from "./dayLane";
import { sortJobs } from "./hustleColor";
import { useKeepInView } from "./keepInView";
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
  The faint + under a day's cards. Opening it shows a small pop-up on top of the
  +, so no lane or report moves; the day is already known, so the app never
  asks for it.

  The open day lives in WeekBoard (`open`), so only one pop-up is open at a
  time. The panel is mounted only while open, so it starts fresh every time.
*/

export default function DayAdd({ dateStr, dayLabel, jobs, open, onOpen, onClose, onCreateShift, onCreateJob, onCreateEvent, onAdded }) {
  // The + stays in place while the panel is open: the panel floats on top of it
  // (position: absolute in DayAdd.css), so nothing in the lane moves.
  return (
    <div className="day-add">
      <button
        type="button"
        className={`day-add-btn${open ? " is-open" : ""}`}
        onClick={onOpen}
        aria-label={`Add to ${dayLabel}`}
        aria-expanded={open}
      >
        +<span className="day-add-word"> Add</span>
      </button>
      {open && (
        <Panel
          dateStr={dateStr}
          dayLabel={dayLabel}
          jobs={jobs}
          onClose={onClose}
          onCreateShift={onCreateShift}
          onCreateJob={onCreateJob}
          onCreateEvent={onCreateEvent}
          onAdded={onAdded}
        />
      )}
    </div>
  );
}

function Panel({ dateStr, dayLabel, jobs, onClose, onCreateShift, onCreateJob, onCreateEvent, onAdded }) {
  const [step, setStep] = useState("choose"); // "choose" | "job" | "newjob" | "hours" | "event"
  const [eventTitle, setEventTitle] = useState("");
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
    panelRef.current?.querySelector("button, input, select")?.focus({ preventScroll: true });
  }, [step]);

  // If a step is tall enough to run off the bottom, slide it up (never moves the page)
  useKeepInView(panelRef, step);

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
    // A salary job with usual hours: one tap adds the shift. The hours come
    // from the job, never from the last-shift lookup.
    const usual = oneTapHours(picked);
    if (usual) {
      setJob(picked);
      setIsNewJob(false);
      setError("");
      setNote("Usual hours");
      setStartMin(usual.startMin);
      setLength(usual.length);
      edited.current = true;
      setStep("hours"); // shown while saving; on a failure the hours are right there to retry
      handleAdd({ job: picked, startMin: usual.startMin, length: usual.length });
      return;
    }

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

  function chooseEvent() {
    setError("");
    setStartMin(DEFAULT_START);
    setLength(60);
    setStep("event");
  }

  async function handleSaveEvent(e) {
    e.preventDefault();
    const problem = validateEvent({ title: eventTitle });
    if (problem) return setError(problem);

    setSaving(true);
    setError("");
    try {
      const saved = await onCreateEvent(eventPayload({ title: eventTitle, dateStr, startMin, length }));
      onAdded({ message: addedMessage(saved.title, startMin, length), kind: "event", id: saved.id });
      onClose();
    } catch (err) {
      // Name and times stay as they are, so the user can just press Save again
      setError(err.message || "Couldn't save the event. Try again.");
      setSaving(false);
    }
  }

  async function handleAdd(override = {}) {
    const useJob = override.job ?? job;
    const useStart = override.startMin ?? startMin;
    const useLength = override.length ?? length;
    setSaving(true);
    setError("");
    try {
      const { job: saved, shift } = await addShift({
        existingJob: useJob,
        draft,
        jobs,
        dateStr,
        startMin: useStart,
        length: useLength,
        onCreateJob,
        onCreateShift,
        onJobCreated: setJob, // a retry after a failed shift reuses it
      });
      onAdded({ message: addedMessage(saved.name, useStart, useLength), kind: "shift", id: shift.id });
      onClose();
    } catch (err) {
      // Hours stay as they are, so the user can just press Add again
      setError(err.message || "Couldn't save the shift. Try again.");
      setSaving(false);
    }
  }

  return (
    <div className="day-add-panel" ref={panelRef} role="dialog" aria-label={`Add to ${dayLabel}`}>
      {step === "choose" && (
        <div className="day-add-form">
          <p className="day-add-title">Add to {dayLabel}</p>
          <div className="day-add-choose">
            <button type="button" className="day-add-choice" onClick={() => setStep("job")}>
              Shift
            </button>
            <button type="button" className="day-add-choice" onClick={chooseEvent}>
              Event
            </button>
          </div>
          <button type="button" className="day-add-cancel" onClick={onClose}>
            Cancel
          </button>
        </div>
      )}

      {step === "job" && <JobStep jobs={jobs} onPick={pickJob} onNew={startNewJob} onBack={() => setStep("choose")} />}

      {step === "event" && (
        <form className="day-add-form" onSubmit={handleSaveEvent} noValidate>
          <p className="day-add-title">New event</p>
          <input
            className="shift-input"
            aria-label="Event name"
            placeholder="e.g. Doctor appointment"
            maxLength={80}
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            disabled={saving}
          />
          <TimeFields
            idPrefix={`day-add-event-${dateStr}`}
            startLabel="From"
            endLabel="To"
            startMin={startMin}
            length={length}
            onStart={setStartMin}
            onLength={setLength}
            disabled={saving}
          />
          {error && (
            <div className="shift-form-error" role="alert">
              {error}
            </div>
          )}
          <div className="day-add-actions">
            <button type="button" className="shift-cancel-btn" onClick={() => setStep("choose")} disabled={saving}>
              Back
            </button>
            <button type="submit" className="shift-save-btn" disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      )}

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
          <TimeFields
            idPrefix={`day-add-${dateStr}`}
            startLabel="Start"
            endLabel="End"
            startMin={startMin}
            length={length}
            onStart={(m) => {
              edited.current = true;
              setStartMin(m);
            }}
            onLength={(len) => {
              edited.current = true;
              setLength(len);
            }}
            disabled={saving}
          />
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
            <button type="button" className="shift-save-btn" onClick={() => handleAdd()} disabled={saving}>
              {saving ? "Adding..." : "Add"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function JobStep({ jobs, onPick, onNew, onBack }) {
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
      <button type="button" className="day-add-cancel" onClick={onBack}>
        Back
      </button>
    </div>
  );
}

// Start and end pickers shared by the shift hours step and the event step.
// Length is the source of truth; the end time is derived from it.
function TimeFields({ idPrefix, startLabel, endLabel, startMin, length, onStart, onLength, disabled }) {
  return (
    <>
      <div className="day-add-field">
        <label htmlFor={`${idPrefix}-start`} className="shift-label">
          {startLabel}
        </label>
        <select
          id={`${idPrefix}-start`}
          className="shift-input"
          value={startMin}
          onChange={(e) => onStart(Number(e.target.value))}
          disabled={disabled}
        >
          {START_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {formatClock(m)}
            </option>
          ))}
        </select>
      </div>
      <div className="day-add-field">
        <label htmlFor={`${idPrefix}-end`} className="shift-label">
          {endLabel} <span className="day-add-length">{formatLength(length)}</span>
        </label>
        <select
          id={`${idPrefix}-end`}
          className="shift-input"
          value={length}
          onChange={(e) => onLength(Number(e.target.value))}
          disabled={disabled}
        >
          {LENGTH_OPTIONS.map((len) => (
            <option key={len} value={len}>
              {formatClock(startMin + len)}
              {startMin + len >= DAY ? " (+1 day)" : ""}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
