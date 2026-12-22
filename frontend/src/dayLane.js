// Logic behind the day-lane pop-up (DayAdd.jsx): what gets sent to the API and
// the "create the job, then the shift" flow. Pure, so it is unit-tested in
// dayLane.test.js without a browser.

import { defaultColorFor } from "./hustleColor";
import { DEFAULT_LENGTH, DEFAULT_START, LENGTH_OPTIONS, STEP, formatClock, toHHMM } from "./timePicker";

export const NEW_JOB_PAY_TYPES = [
  { value: "hourly", label: "Hourly", suffix: "/hr", placeholder: "18.00", rateLabel: "Hourly rate" },
  { value: "per_gig", label: "Per gig", suffix: "/hr", placeholder: "15.00", rateLabel: "Minimum hourly" },
  { value: "salary", label: "Salary", suffix: "/yr", placeholder: "55000", rateLabel: "Yearly salary" },
];

// The shift the API expects. shift_date is the lane's day, never asked for.
export function shiftPayload({ jobId, dateStr, startMin, length }) {
  return {
    job_id: Number(jobId),
    shift_date: dateStr,
    start_time: toHHMM(startMin),
    end_time: toHHMM(startMin + length),
    planned_minutes: length,
    status: "planned",
  };
}

// "" when the new-job fields are fine, else a message for the user.
export function validateNewJob({ name, rate }) {
  if (!String(name ?? "").trim()) return "Give this job a name.";
  if (rate !== "" && rate != null) {
    const n = Number(rate);
    if (!Number.isFinite(n) || n < 0) return "Enter a pay of 0 or more, or leave it blank.";
  }
  return "";
}

// A new job from the pop-up's three fields. The app picks the color
// (salary = Plain, everything else the next free one).
export function newJobPayload({ name, payType, rate, jobs }) {
  return {
    name: name.trim(),
    job_type: "other",
    pay_type: payType,
    hourly_rate: rate === "" || rate == null ? null : Number(rate),
    gets_tips: false,
    color: defaultColorFor(payType, jobs),
    notes: "",
  };
}

// The event the API expects. event_date is the lane's day; no color means the
// theme's amber.
export function eventPayload({ title, dateStr, startMin, length }) {
  return {
    title: title.trim(),
    event_date: dateStr,
    start_time: toHHMM(startMin),
    planned_minutes: length,
    color: null,
    notes: "",
  };
}

// "" when the event title is fine, else a message for the user.
export function validateEvent({ title }) {
  const text = String(title ?? "").trim();
  if (!text) return "Give this event a name.";
  if (text.length > 80) return "Keep the name to 80 characters or fewer.";
  return "";
}

// Text for the Undo toast: "Sams Club, 5:00 PM – 9:00 PM"
export function addedMessage(jobName, startMin, length) {
  return `${jobName}, ${formatClock(startMin)} – ${formatClock(startMin + length)}`;
}

// Saves one shift, creating the job first when `job` is a new-job draft.
// - `existingJob`: a saved job (picked from the list, or created by an earlier
//   try that then failed). It is never created twice.
// - `onJobCreated` runs right after the job is saved, so the caller can keep it
//   if the shift then fails and the user retries.
// Returns { job, shift }; anything thrown leaves the caller's hours untouched.
export async function addShift({ existingJob, draft, jobs, dateStr, startMin, length, onCreateJob, onCreateShift, onJobCreated }) {
  let job = existingJob;
  if (!job) {
    job = await onCreateJob(newJobPayload({ ...draft, jobs }));
    onJobCreated?.(job);
  }
  const shift = await onCreateShift(shiftPayload({ jobId: job.id, dateStr, startMin, length }));
  return { job, shift };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function parseDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// "17:00:00" -> 1020 minutes since midnight
function toMinutes(time) {
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

// Round to the half-hour steps the pickers offer, so the selects always show it
function snap(minutes) {
  return Math.round(minutes / STEP) * STEP;
}

// Hours and a note for the pop-up from GET /jobs/{id}/last-shift.
// - same weekday as the day being planned: "Same as last Friday, Dec 11"
// - another weekday: says so, so the user knows it is a guess
// - no history: 9:00 AM to 5:00 PM and no note
export function prefillFromLast(last, dateStr) {
  if (!last?.start_time) return { startMin: DEFAULT_START, length: DEFAULT_LENGTH, note: "" };

  const startMin = snap(toMinutes(last.start_time)) % (24 * 60);
  const raw = Number(last.planned_minutes);
  const length = LENGTH_OPTIONS.includes(snap(raw)) ? snap(raw) : DEFAULT_LENGTH;

  const then = parseDate(last.shift_date);
  const when = `${MONTHS[then.getMonth()]} ${then.getDate()}`;
  const sameWeekday = then.getDay() === parseDate(dateStr).getDay();
  const note = sameWeekday
    ? `Same as last ${WEEKDAYS[then.getDay()]}, ${when}`
    : `From your latest shift here (${WEEKDAYS[then.getDay()].slice(0, 3)}, ${when})`;

  return { startMin, length, note };
}
