// Earnings report helpers. The report only draws a "summary" object shaped
// like the future GET /weekly-summary response, so swapping sample data for
// the API later is one line in App.jsx. Money is whole cents; tips are left
// out for now. Unit-tested in earnings.test.js.
//
// Summary shape:
// {
//   start, end,                                  // "YYYY-MM-DD"
//   hustle: { planned_cents, made_cents, shifts }, // hourly and per-gig jobs
//   salary: null | { workday_cents, planned_cents, made_cents, shifts },
//   total:  { planned_cents, made_cents },
// }

import { getWeekRange } from "./week";

export const SAMPLE_SCENARIOS = ["empty", "no-salary", "salary-only", "over"];

// "?sample=over" in the URL picks an edge-state scenario; anything else is
// the normal week.
export function sampleScenario(search = "") {
  const value = new URLSearchParams(search).get("sample");
  return SAMPLE_SCENARIOS.includes(value) ? value : null;
}

// "?sample=loading" and "?sample=error" preview those two states
export function sampleStatus(search = "") {
  const value = new URLSearchParams(search).get("sample");
  return value === "loading" || value === "error" ? value : "ready";
}

// Whole dollars for display: 170400 -> "$1,704"
export function formatMoney(cents) {
  const dollars = Math.round(Number(cents || 0) / 100);
  return `$${dollars.toLocaleString("en-US")}`;
}

// How much of the ring is filled, 0..1. More made than planned stays full.
export function ringFraction(madeCents, plannedCents) {
  if (!(plannedCents > 0)) return 0;
  return Math.min(1, Math.max(0, madeCents / plannedCents));
}

// Which parts of the report to draw.
// - no salary job: the salary section is hidden
// - only a salary job (no hustle shifts): the ring is hidden
// - no hustle shifts at all: the ring shows empty with a hint
export function visibleSections(summary) {
  const hasSalary = Boolean(summary.salary);
  const hasHustle = summary.hustle.shifts > 0;
  return {
    ring: hasHustle || !hasSalary,
    salary: hasSalary,
    hustleEmpty: !hasHustle && !hasSalary,
  };
}

function withTotal(start, end, hustle, salary) {
  return {
    start,
    end,
    hustle,
    salary,
    total: {
      planned_cents: hustle.planned_cents + (salary?.planned_cents ?? 0),
      made_cents: hustle.made_cents + (salary?.made_cents ?? 0),
    },
  };
}

// Example week for the week starting `start` ("YYYY-MM-DD"). The current week
// uses the D1 design numbers, past weeks are all made, future weeks are all
// planned with nothing made, so the week arrows behave like the real thing.
export function sampleSummary(start, { today = new Date(), scenario = null } = {}) {
  const { end } = getWeekRange(new Date(start + "T00:00:00"));
  const currentStart = getWeekRange(today).start;
  const phase = start < currentStart ? "past" : start > currentStart ? "future" : "current";

  const hustlePlanned = 54900;
  const salaryPlanned = 115500; // 5 workdays x $231
  const workday = 23100;

  const share = { past: 1, current: null, future: 0 }[phase];
  const hustleMade = share === null ? 18000 : Math.round(hustlePlanned * share);
  const salaryDays = share === null ? 3 : Math.round(5 * share);

  let hustle = { planned_cents: hustlePlanned, made_cents: hustleMade, shifts: 4 };
  let salary = {
    workday_cents: workday,
    planned_cents: salaryPlanned,
    made_cents: workday * salaryDays,
    shifts: 5,
  };

  if (scenario === "empty") {
    hustle = { planned_cents: 0, made_cents: 0, shifts: 0 };
    salary = null;
  } else if (scenario === "no-salary") {
    salary = null;
  } else if (scenario === "salary-only") {
    hustle = { planned_cents: 0, made_cents: 0, shifts: 0 };
  } else if (scenario === "over") {
    hustle = { ...hustle, made_cents: 61200 };
  }

  return withTotal(start, end, hustle, salary);
}
