// Week math shared by App.jsx and WeekBoard.jsx. Weeks run Monday to
// Sunday, so a Sunday is the last day of the week that started 6 days
// earlier. Unit-tested in week.test.js.

export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// A Date as "YYYY-MM-DD" in local time
export function toDateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Midnight on the Monday of the week containing the given date
export function getWeekStart(date = new Date()) {
  const d = new Date(date);
  // getDay() is 0 on Sunday, so this counts days since Monday (Sunday = 6)
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  d.setHours(0, 0, 0, 0);
  return d;
}

// { start, end } as "YYYY-MM-DD" for the Monday..Sunday week containing date
export function getWeekRange(date = new Date()) {
  const monday = getWeekStart(date);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: toDateString(monday), end: toDateString(sunday) };
}
