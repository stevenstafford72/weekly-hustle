// The days of the week a hustle is worked (jobs.work_days: 0 = Monday ... 6 = Sunday).
// With days and usual hours the backend creates the shifts nine weeks ahead
// (POST /schedule/fill). Unit-tested in workDays.test.js.

export const WEEKDAYS = [
  { value: 0, short: "Mon", full: "Monday" },
  { value: 1, short: "Tue", full: "Tuesday" },
  { value: 2, short: "Wed", full: "Wednesday" },
  { value: 3, short: "Thu", full: "Thursday" },
  { value: 4, short: "Fri", full: "Friday" },
  { value: 5, short: "Sat", full: "Saturday" },
  { value: 6, short: "Sun", full: "Sunday" },
];

// Adds the day if it is missing, removes it if it is there; always sorted
export function toggleDay(days, day) {
  const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
  return next.sort((a, b) => a - b);
}

// "" when fine, else a message. Days need both usual times (the backend checks too).
export function validateSchedule(days, startMin, endMin) {
  if (days.length > 0 && (startMin === "" || endMin === "")) {
    return "Pick a usual start and end for the days you work.";
  }
  return "";
}

// "Mon, Wed, Fri" for a list of days, "" for none
export function describeDays(days) {
  if (!days || days.length === 0) return "";
  if (days.length === 7) return "Every day";
  return WEEKDAYS.filter((d) => days.includes(d.value))
    .map((d) => d.short)
    .join(", ");
}
