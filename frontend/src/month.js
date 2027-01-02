// Month view math: which days the calendar shows and what marks each one.
// Dates are "YYYY-MM-DD" strings in local time. Unit-tested in month.test.js.

import { nearestHustleColor, sortJobs } from "./hustleColor";
import { getWeekStart, toDateString } from "./week";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const MAX_DOTS = 4; // dots in a day before it says "+n"

const parse = (dateStr) => new Date(`${dateStr}T00:00:00`);

// The first day of the month the date is in
export function monthStartOf(date = new Date()) {
  return toDateString(new Date(date.getFullYear(), date.getMonth(), 1));
}

export function addMonths(monthStart, count) {
  const d = parse(monthStart);
  return toDateString(new Date(d.getFullYear(), d.getMonth() + count, 1));
}

// { start, end, days } of the month itself
export function monthRange(monthStart) {
  const d = parse(monthStart);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { start: monthStart, end: toDateString(last), days: last.getDate() };
}

// The calendar's rows: whole Monday-to-Sunday weeks that cover the month
export function monthWeeks(monthStart) {
  const { end } = monthRange(monthStart);
  const day = getWeekStart(parse(monthStart));
  const weeks = [];
  while (toDateString(day) <= end) {
    weeks.push(
      Array.from({ length: 7 }, () => {
        const dateStr = toDateString(day);
        day.setDate(day.getDate() + 1);
        return dateStr;
      })
    );
  }
  return weeks;
}

// "January 2027", or "Jan 2027" where there is little room
export function monthLabel(monthStart, short = false) {
  const d = parse(monthStart);
  const name = MONTHS[d.getMonth()];
  return `${short ? name.slice(0, 3) : name} ${d.getFullYear()}`;
}

// Which month the Month tab opens on from a shown week: today's if today is in
// that week, else the month most of the week is in (its Thursday's).
export function monthForWeek(weekStart, today = new Date()) {
  if (toDateString(getWeekStart(today)) === weekStart) return monthStartOf(today);
  const thursday = parse(weekStart);
  thursday.setDate(thursday.getDate() + 3);
  return monthStartOf(thursday);
}

// Each job with the days it is worked (salary first), then all events as one;
// those with no days are left out. This is the color key.
export function calendarSources(shifts, events, jobs) {
  const worked = shifts.filter((s) => s.status !== "cancelled");
  const sources = sortJobs(jobs).map((job) => ({
    key: `job-${job.id}`,
    kind: "job",
    salary: job.pay_type === "salary",
    label: job.name,
    color: job.color ? nearestHustleColor(job.color) : null, // null = plain
    dates: new Set(worked.filter((s) => s.job_id === job.id).map((s) => s.shift_date)),
  }));
  sources.push({
    key: "events",
    kind: "events",
    salary: false,
    label: "Events",
    color: null,
    dates: new Set(events.map((e) => e.event_date)),
  });
  return sources.filter((s) => s.dates.size > 0);
}

// One day's marks: a line for a salary job, a dot for each other job and for
// each event. `lines` has a place for every salary job in `sources`, null when
// it is off that day, so a job's line stays at the same height across days.
export function dayMarks(date, sources, events) {
  const lines = sources.filter((s) => s.salary).map((s) => (s.dates.has(date) ? s : null));
  const dots = [
    ...sources.filter((s) => s.kind === "job" && !s.salary && s.dates.has(date)),
    ...events
      .filter((e) => e.event_date === date)
      .map((e) => ({ key: `event-${e.id}`, kind: "events", label: e.title, color: null })),
  ];
  return { lines, dots };
}
