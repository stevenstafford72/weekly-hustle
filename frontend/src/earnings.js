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
//   breakdown: [{ job_id, job_name, amount_cents, tips_cents, tips_made_cents, tips_on_check }],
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

// Splits the sample hustle money over two example jobs
function sampleBreakdown({ planned_cents }) {
  if (!planned_cents) return [];
  const first = Math.round(planned_cents * 0.6);
  return [
    { job_id: 1, job_name: "Sample Cafe", amount_cents: first - 2000, tips_cents: 2000, tips_made_cents: 2000, tips_on_check: false },
    { job_id: 2, job_name: "Sample Courier", amount_cents: planned_cents - first, tips_cents: 0, tips_made_cents: 0, tips_on_check: false },
  ];
}

// Cash tips already inside the made money: the ring's tips piece. Tips on a
// paycheck are not in the ring's total, so they can't be a piece of it.
export function madeTipCents(breakdown, madeCents) {
  const tips = (breakdown ?? [])
    .filter((job) => !job.tips_on_check)
    .reduce((sum, job) => sum + (job.tips_made_cents ?? 0), 0);
  return Math.min(tips, madeCents);
}

function withTotal(start, end, hustle, salary) {
  return {
    start,
    end,
    hustle,
    salary,
    breakdown: sampleBreakdown(hustle),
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
