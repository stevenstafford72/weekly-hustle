import { useEffect, useState } from "react";
import "./AddShiftPortal.css"; // shared modal look: .shift-modal, .shift-input, .shift-chip, buttons
import "./ManageHustlesPortal.css";
import { HUSTLE_COLORS, defaultColorFor, sortJobs } from "./hustleColor";
import { START_OPTIONS, formatClock } from "./timePicker";
import { PAY_TYPES, amountPayload, jobTypeDetailPayload, payTypeInfo, validateAmount } from "./payTypes";
import { timeToMinutes, usualHoursPayload, validateUsualHours } from "./usualHours";
import {
  PAY_FREQUENCIES,
  TIPS_PAID,
  hasPaydays,
  paySchedulePayload,
  salaryBreakdown,
  validatePaySchedule,
} from "./paySchedule";
import { WEEKDAYS, describeDays, toggleDay, validateSchedule } from "./workDays";
import { toDateString } from "./week";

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
    salary_amount: initial.salary_amount ?? "",
    job_type_detail: initial.job_type_detail ?? "",
    notes: initial.notes ?? "",
    // minutes since midnight, or "" for Not set
    usual_start: timeToMinutes(initial.usual_start) ?? "",
    usual_end: timeToMinutes(initial.usual_end) ?? "",
    work_days: initial.work_days ?? [],
    pay_frequency: initial.pay_frequency ?? "",
    last_payday: initial.last_payday ?? "",
    check_take_home: initial.check_take_home ?? "",
    check_gross: initial.check_gross ?? "",
    tips_paid: initial.tips_paid ?? (initial.gets_tips ? "cash" : "none"),
  }));
  const [colorChosen, setColorChosen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [localError, setLocalError] = useState("");

  const pay = payTypeInfo(form.pay_type);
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

    const amountProblem = validateAmount(form.pay_type, form[pay.field]);
    if (amountProblem) {
      setLocalError(amountProblem);
      return;
    }

    const usualProblem = validateUsualHours(form.usual_start, form.usual_end);
    if (usualProblem) {
      setLocalError(usualProblem);
      return;
    }

    const scheduleProblem = validateSchedule(form.work_days, form.usual_start, form.usual_end);
    if (scheduleProblem) {
      setLocalError(scheduleProblem);
      return;
    }

    const paydayProblem = validatePaySchedule(
      form.pay_frequency,
      form.last_payday,
      form.check_take_home,
      form.check_gross,
      toDateString(new Date())
    );
    if (paydayProblem) {
      setLocalError(paydayProblem);
      return;
    }

    onSave({
      ...paySchedulePayload(form.pay_frequency, form.last_payday, form.check_take_home, form.check_gross),
      work_days: form.work_days,
      ...usualHoursPayload(form.usual_start, form.usual_end), // PUT overwrites the whole job
      name,
      job_type: form.job_type,
      ...jobTypeDetailPayload(form.job_type, form.job_type_detail),
      pay_type: form.pay_type,
      ...amountPayload(form.pay_type, form),
      tips_paid: form.tips_paid,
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
        {form.job_type === "other" && (
          <input
            className="shift-input"
            aria-label="What kind of work is it?"
            placeholder="What kind of work? (optional) e.g. Dog walking"
            maxLength={60}
            value={form.job_type_detail}
            onChange={(e) => set("job_type_detail", e.target.value)}
          />
        )}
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
              value={form[pay.field]}
              onChange={(e) => set(pay.field, e.target.value)}
            />
            <span className="hm-money-affix" aria-hidden="true">
              {pay.suffix}
            </span>
          </label>
        </div>
        <p className="hm-hint">{pay.hint}</p>

        <div className="hm-usual">
          <div className="shift-label" id="hm-days-label">
            Days you work <span className="hm-optional">optional</span>
          </div>
          <div className="hm-days" role="group" aria-labelledby="hm-days-label">
            {WEEKDAYS.map((d) => (
              <button
                key={d.value}
                type="button"
                className={"hm-day" + (form.work_days.includes(d.value) ? " is-on" : "")}
                aria-pressed={form.work_days.includes(d.value)}
                aria-label={d.full}
                onClick={() => set("work_days", toggleDay(form.work_days, d.value))}
              >
                {d.short}
              </button>
            ))}
          </div>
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
            {form.work_days.length > 0
              ? `Shifts are added for you every ${describeDays(form.work_days)}, nine weeks ahead. Delete or change any of them on the board.`
              : "One tap on this hustle in a day's + adds a shift with these hours. Pick days to have them added for you."}
            {form.work_days.length > 0 && form.pay_type === "salary"
              ? ` Your salary is split over ${form.work_days.length} work ${form.work_days.length === 1 ? "day" : "days"} a week.`
              : ""}
          </p>
        </div>
      </div>

      <div className="shift-field">
        <div className="hm-usual">
          <div className="hm-usual-field hm-wide">
            <label htmlFor="hm-pay-frequency" className="shift-label">
              How often you get paid <span className="hm-optional">optional</span>
            </label>
            <select
              id="hm-pay-frequency"
              className="shift-input"
              value={form.pay_frequency}
              onChange={(e) => set("pay_frequency", e.target.value)}
            >
              <option value="">Not set</option>
              {PAY_FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          {hasPaydays(form.pay_frequency) && (
            <>
              <div className="hm-usual-field">
                <label htmlFor="hm-last-payday" className="shift-label">
                  Your last payday
                </label>
                <input
                  id="hm-last-payday"
                  type="date"
                  className="shift-input"
                  max={toDateString(new Date())}
                  value={form.last_payday}
                  onChange={(e) => set("last_payday", e.target.value)}
                />
              </div>
              <div className="hm-usual-field">
                <label htmlFor="hm-take-home" className="shift-label">
                  What you took home <span className="hm-optional">optional</span>
                </label>
                <input
                  id="hm-take-home"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  placeholder="$ on that day"
                  className="shift-input"
                  value={form.check_take_home}
                  onChange={(e) => set("check_take_home", e.target.value)}
                />
              </div>
              {form.pay_type !== "salary" && (
                <div className="hm-usual-field">
                  <label htmlFor="hm-check-gross" className="shift-label">
                    Before taxes <span className="hm-optional">optional</span>
                  </label>
                  <input
                    id="hm-check-gross"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="$ from your pay stub"
                    className="shift-input"
                    value={form.check_gross}
                    onChange={(e) => set("check_gross", e.target.value)}
                  />
                </div>
              )}
            </>
          )}
          <p className="hm-hint hm-usual-hint">{payHint(form)}</p>
        </div>
      </div>

      <div className="shift-field">
        <label htmlFor="hm-tips-paid" className="shift-label">
          Tips
        </label>
        <select
          id="hm-tips-paid"
          className="shift-input"
          value={form.tips_paid}
          onChange={(e) => set("tips_paid", e.target.value)}
        >
          {TIPS_PAID.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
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

// Shape every job follows (matches what the form sends to the API).
// color is saved per job; null = Plain (the quiet black/white card).
const EMPTY_JOB = {
  name: "",
  job_type: "delivery",
  pay_type: "hourly",
  hourly_rate: null,
  salary_amount: null,
  job_type_detail: null,
  gets_tips: false,
  color: null,
  notes: "",
  usual_start: null,
  usual_end: null,
  work_days: [],
  pay_frequency: null,
  last_payday: null,
  check_take_home: null,
  check_gross: null,
  tips_paid: "none",
};

const dollars = (n) => `$${Math.round(n).toLocaleString("en-US")}`;

// The line under the pay schedule: what the app will do with it. For a salary it
// shows the maths of one check, so a deduction like insurance is easy to see.
function payHint(form) {
  if (!form.pay_frequency) return "Say how you get paid and the app lists your paydays and estimates each check.";
  if (!hasPaydays(form.pay_frequency)) {
    return "Paid at the end of each shift, so there are no paydays. Enter what you made on each shift's card.";
  }
  if (form.pay_type === "salary") {
    const parts = salaryBreakdown(form.salary_amount, form.pay_frequency, form.check_take_home);
    if (parts && parts.takenOut !== null) {
      return `${dollars(Number(form.salary_amount))} a year is ${dollars(parts.gross)} a check before taxes. You took home ${dollars(Number(form.check_take_home))}, so about ${dollars(parts.takenOut)} (${parts.percent}%) is taken out for taxes, insurance and the rest. Future checks use your take-home.`;
    }
    if (parts) {
      return `${dollars(Number(form.salary_amount))} a year is ${dollars(parts.gross)} a check before taxes. Add what you took home and the app shows the rest.`;
    }
    return "Add your yearly salary above, and the app splits it into checks.";
  }
  return "Each check is estimated from your shifts since the last payday × your rate, then the share you took home last time. Add before taxes to get that share.";
}


