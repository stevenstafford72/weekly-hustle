// How a hustle pays: how often, the LAST payday (the backend counts every other
// payday forwards and backwards from it) and what the user took home that day.
// Unit-tested in paySchedule.test.js.

// "" = not set. per_shift = paid out at the end of each shift (no paydays).
export const PAY_FREQUENCIES = [
  { value: "per_shift", label: "Paid out each shift" },
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Bi-weekly" },
  { value: "semimonthly", label: "Semi-monthly (e.g. 1st & 15th)" },
  { value: "monthly", label: "Monthly" },
];

export const TIPS_PAID = [
  { value: "none", label: "No tips" },
  { value: "cash", label: "Paid out each shift (cash)" },
  { value: "check", label: "Added to my paycheck" },
];

export const PERIODS_PER_YEAR = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };

// Does this frequency have paydays to count from (a last payday)?
export function hasPaydays(frequency) {
  return frequency in PERIODS_PER_YEAR;
}

function problemWithAmount(text, label) {
  const value = String(text ?? "").trim();
  if (value === "") return "";
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? "" : `${label} must be 0 or more.`;
}

// "" when fine, else a message. `today` is "YYYY-MM-DD"; the last payday has happened.
export function validatePaySchedule(frequency, lastPayday, takeHome, gross, today) {
  if (!hasPaydays(frequency)) return "";
  if (lastPayday === "") return "Pick your last payday, so the app can count the paydays from it.";
  if (today && lastPayday > today) return "Last payday is the one that already happened. Pick a date up to today.";
  const amount = problemWithAmount(takeHome, "What you took home") || problemWithAmount(gross, "Before taxes");
  if (amount) return amount;
  if (String(gross).trim() !== "" && String(takeHome).trim() === "") {
    return "Add what you took home too, or clear the before-taxes amount.";
  }
  return "";
}

// PUT overwrites the whole job, so these go out every time (null clears them)
export function paySchedulePayload(frequency, lastPayday, takeHome, gross) {
  if (!frequency) return { pay_frequency: null, last_payday: null, check_take_home: null, check_gross: null };
  if (!hasPaydays(frequency)) return { pay_frequency: frequency, last_payday: null, check_take_home: null, check_gross: null };
  const amount = (text) => (String(text ?? "").trim() === "" ? null : Number(text));
  return {
    pay_frequency: frequency,
    last_payday: lastPayday,
    check_take_home: amount(takeHome),
    check_gross: amount(gross),
  };
}

// A salary split into checks: { gross, takenOut, percent } in dollars, or null
// when there is not enough to say. takeHome may be "" (then only gross is given).
export function salaryBreakdown(salary, frequency, takeHome) {
  const yearly = Number(salary);
  const periods = PERIODS_PER_YEAR[frequency];
  if (!periods || !(yearly > 0)) return null;
  const gross = Math.round((yearly / periods) * 100) / 100;
  const home = String(takeHome ?? "").trim() === "" ? null : Number(takeHome);
  if (home === null || !Number.isFinite(home)) return { gross, takenOut: null, percent: null };
  const takenOut = Math.round((gross - home) * 100) / 100;
  return { gross, takenOut, percent: gross > 0 ? Math.round((takenOut / gross) * 100) : null };
}

// "2026-12-31" -> "Thu, Dec 31" (read as a calendar date, not a moment, so no time zone shift)
export function formatPayday(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
