// Time report math: how the 168 hours of a week split into free, work and
// sleep. Work is every shift's planned length (hustle or salary alike).
// Everything is computed in tenths of an hour so the three numbers always
// add up to exactly 168. Unit-tested in time.test.js.

export const HOURS_IN_WEEK = 168;
export const SLEEP_HOURS = 49; // 7h x 7 nights, fixed for now

const TENTHS_IN_WEEK = HOURS_IN_WEEK * 10;
const MINUTES_PER_TENTH = 6;

// { work, sleep, free, over } in hours, one decimal. `over` is how many hours
// work + sleep go past the week (0 when it fits); free never goes below 0.
export function weekHours(shifts = [], { sleepHours = SLEEP_HOURS } = {}) {
  const workMinutes = shifts
    .filter((s) => s.status !== "cancelled")
    .reduce((sum, s) => sum + Number(s.planned_minutes || 0), 0);

  const work = Math.round(workMinutes / MINUTES_PER_TENTH);
  const sleep = Math.round(sleepHours * 10);
  const left = TENTHS_IN_WEEK - sleep - work;

  return {
    work: work / 10,
    sleep: sleep / 10,
    free: Math.max(0, left) / 10,
    over: Math.max(0, -left) / 10,
  };
}

// "40h", "25.5h", "0h": one decimal, ".0" dropped
export function formatHours(hours) {
  return `${Number(Number(hours || 0).toFixed(1))}h`;
}

const ORDER = ["free", "work", "sleep"];

// Pie slices clockwise from 12 o'clock in the order free, work, sleep, as
// { key, hours, start, end } with angles in degrees. Slices with no hours are
// left out. When the week is over-scheduled the slices are scaled to fit the
// circle, so nothing is ever negative.
export function pieSlices(hours) {
  const parts = ORDER.map((key) => ({ key, hours: hours[key] })).filter((p) => p.hours > 0);
  const sum = parts.reduce((total, p) => total + p.hours, 0);
  if (sum === 0) return [];

  let angle = 0;
  return parts.map((p, i) => {
    const start = angle;
    angle = i === parts.length - 1 ? 360 : angle + (p.hours / sum) * 360;
    return { ...p, start, end: angle };
  });
}

function point(cx, cy, r, degrees) {
  const radians = ((degrees - 90) * Math.PI) / 180; // 0 degrees is 12 o'clock
  return [cx + r * Math.cos(radians), cy + r * Math.sin(radians)];
}

// SVG path for one pie slice. A full circle is drawn as two half arcs, since
// a single arc from a point to itself draws nothing.
export function slicePath(cx, cy, r, start, end) {
  const f = (n) => n.toFixed(2);
  if (end - start >= 359.99) {
    const [x1, y1] = point(cx, cy, r, 0);
    const [x2, y2] = point(cx, cy, r, 180);
    return `M${f(x1)} ${f(y1)} A${r} ${r} 0 1 1 ${f(x2)} ${f(y2)} A${r} ${r} 0 1 1 ${f(x1)} ${f(y1)} Z`;
  }
  const [x1, y1] = point(cx, cy, r, start);
  const [x2, y2] = point(cx, cy, r, end);
  const large = end - start > 180 ? 1 : 0;
  return `M${cx} ${cy} L${f(x1)} ${f(y1)} A${r} ${r} 0 ${large} 1 ${f(x2)} ${f(y2)} Z`;
}
