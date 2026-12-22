import { useEffect, useState } from "react";
import "./AddShiftPortal.css"; // shared modal look: .shift-modal, .shift-input, .shift-chip, buttons
import "./ManageHustlesPortal.css";
import { HUSTLE_COLORS, defaultColorFor, sortJobs } from "./hustleColor";
import { START_OPTIONS, formatClock } from "./timePicker";
import { timeToMinutes, usualHoursPayload, validateUsualHours } from "./usualHours";

export default function ManageHustlesPortal({
  jobs = [],
  onCreateJob,
  onUpdateJob,
  onDeleteJob,
  onClose,
}) {
  // null = list view, "new" = adding, a job id = editing that job
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isNew = editing === "new";
  const editingJob = editing && !isNew ? jobs.find((j) => j.id === editing) : null;
  const sortedJobs = sortJobs(jobs);

  function openForm(id) {
    setError("");
    setEditing(id);
  }

  function backToList() {
    setError("");
    setEditing(null);
  }

  // Escape goes back to the list first, then closes
  useEffect(() => {
    function handleKey(e) {
      if (e.key !== "Escape" || busy) return;
      if (editing !== null) backToList();
      else onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [editing, busy, onClose]);

  async function runAction(action, fallbackMessage) {
    setBusy(true);
    setError("");
    try {
      await action();
      setEditing(null);
    } catch (err) {
      setError(err.message || fallbackMessage);
    } finally {
      setBusy(false);
    }
  }

  function handleSave(data) {
    if (isNew && !onCreateJob) return setError("Job creation API is not connected.");
    if (!isNew && !onUpdateJob) return setError("Job update API is not connected.");

    runAction(
      () => (isNew ? onCreateJob(data) : onUpdateJob(editing, data)),
      "Couldn't save this hustle. Try again.",
    );
  }

  function handleDelete() {
    if (!onDeleteJob) return setError("Job delete API is not connected.");
    runAction(() => onDeleteJob(editing), "Couldn't delete this hustle. Try again.");
  
  }

  const inForm = editing !== null;
  const title = !inForm ? "Manage hustles" : isNew ? "New hustle" : "Edit hustle";

  return (
    <div
      className="shift-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="shift-modal hm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hm-title"
      >
        <header className="shift-modal-header">
          <div className="hm-title-row">
            {inForm && (
              <button
                type="button"
                className="shift-close-btn"
                onClick={backToList}
                disabled={busy}
                aria-label="Back to hustles"
              >
                ‹
              </button>
            )}
            <h2 id="hm-title">{title}</h2>
          </div>

          <button
            type="button"
            className="shift-close-btn"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
          >
            ×
          </button>
        </header>

        {inForm ? (
          <JobForm
            key={editing}
            initial={editingJob ?? { ...EMPTY_JOB, color: defaultColorFor(EMPTY_JOB.pay_type, jobs) }}
            jobs={jobs}
            isNew={isNew}
            busy={busy}
            error={error}
            onSave={handleSave}
            onDelete={handleDelete}
            onCancel={backToList}
          />
        ) : (
          <div className="hm-list-view">
            {jobs.length === 0 ? (
              <div className="hm-empty">
                <p className="hm-empty-title">No hustles yet</p>
                <p>Add the jobs you pick up shifts for and they'll show up in Add shift.</p>
              </div>
            ) : (
              <JobList jobs={sortedJobs} onPick={openForm} />
            )}

            <button type="button" className="hm-add-btn" onClick={() => openForm("new")}>
              + Add hustle
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- list ---------- */

function JobList({ jobs, onPick }) {
  return (
    <section className="hm-group">
      <ul className="hm-list">
        {jobs.map((job) => (
          <li key={job.id}>
            <button type="button" className="hm-row" onClick={() => onPick(job.id)}>
              <span
                className="hm-dot"
                style={{ "--dot": job.color || "var(--text-faint)" }}
                aria-hidden="true"
              />
              <span className="hm-row-text">
                <span className="hm-row-name">{job.name}</span>
              </span>
              {job.pay_type === "salary" && <span className="hm-pill">Salary</span>}
              <span className="hm-row-chevron" aria-hidden="true">
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- form ---------- */

function Segmented({ labelledBy, options, value, onChange }) {
  return (
    <div className="hm-segmented" role="radiogroup" aria-labelledby={labelledBy}>
      {options.map((opt) => (
        <button
          key={String(opt.value)}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          className={`hm-segment${value === opt.value ? " is-active" : ""}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function JobForm({ initial, jobs, isNew, busy, error, onSave, onDelete, onCancel }) {
  const [form, setForm] = useState(() => ({
    ...EMPTY_JOB,
    ...initial,
    hourly_rate: initial.hourly_rate ?? "",
    notes: initial.notes ?? "",
    // minutes since midnight, or "" for Not set
    usual_start: timeToMinutes(initial.usual_start) ?? "",
    usual_end: timeToMinutes(initial.usual_end) ?? "",
  }));
  const [colorChosen, setColorChosen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [localError, setLocalError] = useState("");

  const pay = PAY_TYPES.find((p) => p.value === form.pay_type) ?? PAY_TYPES[0];
  const shownError = localError || error;

  function set(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  // A new job's color follows its pay type (salary = Plain) until the user picks one
  function setPayType(value) {
    setForm((prev) => ({
      ...prev,
      pay_type: value,
      color: isNew && !colorChosen ? defaultColorFor(value, jobs) : prev.color,
    }));
  }

  function chooseColor(value) {
    setColorChosen(true);
    set("color", value);
  }

  function handleSubmit(e) {
    e.preventDefault();
    setLocalError("");

    const name = form.name.trim();
    if (!name) {
      setLocalError("Give this hustle a name.");
      return;
    }

    let rate = null;
    if (form.hourly_rate !== "") {
      rate = Number(form.hourly_rate);
      if (!Number.isFinite(rate) || rate < 0) {
        setLocalError("Enter an hourly rate of 0 or more, or leave it blank.");
        return;
      }
    }

    const usualProblem = validateUsualHours(form.usual_start, form.usual_end);
    if (usualProblem) {
      setLocalError(usualProblem);
      return;
    }

    onSave({
      ...usualHoursPayload(form.usual_start, form.usual_end), // PUT overwrites the whole job
      name,
      job_type: form.job_type,
      pay_type: form.pay_type,
      hourly_rate: rate,
      gets_tips: form.gets_tips, // no field for it yet; keep what is saved
      color: form.color,
      notes: form.notes.trim(),
    });
  }

  return (
    <form className="shift-form" onSubmit={handleSubmit} noValidate>
      <div className="shift-field">
        <label htmlFor="hm-name" className="shift-label">
          Name
        </label>
        <input
          id="hm-name"
          className="shift-input"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          placeholder="e.g. DoorDash"
          maxLength={60}
          autoFocus={isNew}
        />
      </div>

      <div className="shift-field">
        <span className="shift-label" id="hm-color-label">
          Color
        </span>
        <div className="hm-swatches" role="radiogroup" aria-labelledby="hm-color-label">
          <button
            type="button"
            role="radio"
            aria-checked={!form.color}
            aria-label="Plain"
            title="Plain"
            className={`hm-swatch hm-swatch--plain${!form.color ? " is-active" : ""}`}
            onClick={() => chooseColor(null)}
          />
          {HUSTLE_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={form.color === c.value}
              aria-label={c.name}
              className={`hm-swatch${form.color === c.value ? " is-active" : ""}`}
              style={{ "--swatch": c.value }}
              onClick={() => chooseColor(c.value)}
            />
          ))}
        </div>
      </div>

      <div className="shift-field">
        <label htmlFor="hm-type" className="shift-label">
          Type of work
        </label>
        <select
          id="hm-type"
          className="shift-input"
          value={form.job_type}
          onChange={(e) => set("job_type", e.target.value)}
        >
          {JOB_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="shift-field">
        <span className="shift-label" id="hm-pay-label">
          Pay
        </span>
        <Segmented
          labelledBy="hm-pay-label"
          value={form.pay_type}
          onChange={setPayType}
          options={PAY_TYPES.map((p) => ({ value: p.value, label: p.label }))}
        />

        <div className="hm-pay-row">
          <label className="hm-money">
            <span className="hm-money-affix" aria-hidden="true">
              $
            </span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              aria-label={`${pay.rateLabel} (optional)`}
              placeholder={pay.placeholder}
              value={form.hourly_rate}
              onChange={(e) => set("hourly_rate", e.target.value)}
            />
            <span className="hm-money-affix" aria-hidden="true">
              {pay.suffix}
            </span>
          </label>
        </div>
        <p className="hm-hint">{pay.hint}</p>

        {form.pay_type === "salary" && (
          <div className="hm-usual">
            <div className="hm-usual-field">
              <label htmlFor="hm-usual-start" className="shift-label">
                Usual start
              </label>
              <UsualSelect id="hm-usual-start" value={form.usual_start} onChange={(v) => set("usual_start", v)} />
            </div>
            <div className="hm-usual-field">
              <label htmlFor="hm-usual-end" className="shift-label">
                Usual end
              </label>
              <UsualSelect id="hm-usual-end" value={form.usual_end} onChange={(v) => set("usual_end", v)} />
            </div>
            <p className="hm-hint hm-usual-hint">
              One tap on this job in a day's + adds a shift with these hours. Changing them only affects
              shifts you add afterwards.
            </p>
          </div>
        )}
      </div>

      <div className="shift-field">
        <label htmlFor="hm-notes" className="shift-label">
          Notes <span className="hm-optional">optional</span>
        </label>
        <textarea
          id="hm-notes"
          className="shift-input hm-notes"
          rows={2}
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Anything worth remembering about this job"
          maxLength={300}
        />
      </div>

      {shownError && (
        <div className="shift-form-error" role="alert">
          {shownError}
        </div>
      )}

      {confirmingDelete ? (
        <div className="hm-confirm" role="alert">
          <p>
            Delete <strong>{initial.name}</strong>? You won't be able to add new shifts for it.
          </p>
          <div className="shift-actions">
            <button
              type="button"
              className="shift-cancel-btn"
              onClick={() => setConfirmingDelete(false)}
              disabled={busy}
            >
              Keep it
            </button>
            <button type="button" className="hm-delete-btn" onClick={onDelete} disabled={busy}>
              {busy ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      ) : (
        <div className="shift-actions">
          {!isNew && (
            <button
              type="button"
              className="hm-text-danger"
              onClick={() => setConfirmingDelete(true)}
              disabled={busy}
            >
              Delete
            </button>
          )}
          <button type="button" className="shift-cancel-btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="shift-save-btn" disabled={busy}>
            {busy ? "Saving..." : isNew ? "Add hustle" : "Save changes"}
          </button>
        </div>
      )}
    </form>
  );
}
function UsualSelect({ id, value, onChange }) {
  return (
    <select
      id={id}
      className="shift-input"
      value={value}
      onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
    >
      <option value="">Not set</option>
      {START_OPTIONS.map((m) => (
        <option key={m} value={m}>
          {formatClock(m)}
        </option>
      ))}
    </select>
  );
}

const JOB_TYPES = [
  { value: "delivery", label: "Delivery" },
  { value: "rideshare", label: "Rideshare" },
  { value: "security", label: "Security" },
  { value: "valet", label: "Valet" },
  { value: "food_service", label: "Food service" },
  { value: "retail", label: "Retail" },
  { value: "tech", label: "Tech" },
  { value: "other", label: "Other" },
];

const PAY_TYPES = [
  {
    value: "hourly", label: "Hourly", suffix: "/hr", rateLabel: "Hourly rate", placeholder: "18.00",
    hint: "Shifts are estimated as hours × your rate.",
  },
  {
    value: "per_gig", label: "Per gig", suffix: "/hr", rateLabel: "Minimum hourly", placeholder: "15.00",
    hint: "Pay changes from shift to shift? Enter the least you usually make per hour. We use it to estimate your week, so it's a safe floor. When you make more, log the real amount.",
  },
  {
    value: "salary", label: "Salary", suffix: "/yr", rateLabel: "Yearly salary", placeholder: "55000",
    hint: "Salary jobs are tagged and listed first because they run on a set schedule and a set amount.",
  },
];

// Shape every job follows (matches what the form sends to the API).
// color is saved per job; null = Plain (the quiet black/white card).
const EMPTY_JOB = {
  name: "",
  job_type: "delivery",
  pay_type: "hourly",
  hourly_rate: null,
  gets_tips: false,
  color: null,
  notes: "",
  usual_start: null,
  usual_end: null,
};

