// Time report math: how the hours of a week or month split into work, events,
// sleep and free. Work is every shift's planned length (hustle or salary alike); an
// event counts only for the time it isn't during a shift. Everything is
// computed in tenths of an hour so the parts always add up to all the hours.
// Unit-tested in time.test.js.

// Sleep a night: the user picks it on the report, saved on this device
export const MIN_SLEEP = 4;
export const MAX_SLEEP = 8;
export const DEFAULT_SLEEP = 7;
const SLEEP_KEY = "sleep-hours";

const MINUTES_PER_TENTH = 6;

export function clampSleep(hours) {
  const n = Math.round(Number(hours));
  if (!Number.isFinite(n) || n === 0) return DEFAULT_SLEEP;
  return Math.min(MAX_SLEEP, Math.max(MIN_SLEEP, n));
}

// Storage can be blocked (private windows), so both of these never throw
export function loadSleep(storage = globalThis.localStorage) {
  try {
    return clampSleep(storage.getItem(SLEEP_KEY));
  } catch {
    return DEFAULT_SLEEP;
  }
}

export function saveSleep(hours, storage = globalThis.localStorage) {
  try {
    storage.setItem(SLEEP_KEY, String(hours));
  } catch {
    // not saved: the choice still holds until the page is closed
  }
}

// [from, to] in minutes on one shared clock, so overnight items reach the next day
function span(date, time, minutes) {
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  const from = Date.parse(date) / 60000 + h * 60 + m;
  return [from, from + Number(minutes)];
}

// The same time covered, with no two spans overlapping
function merge(spans) {
  const merged = [];
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}

// Minutes of events that are not during a shift
function eventMinutes(events, shifts) {
  const busy = merge(
    shifts.filter((s) => s.start_time).map((s) => span(s.shift_date, s.start_time, s.planned_minutes))
  );
  return merge(events.map((e) => span(e.event_date, e.start_time, e.planned_minutes))).reduce(
    (sum, [from, to]) => {
      const covered = busy.reduce((c, [a, b]) => c + Math.max(0, Math.min(to, b) - Math.max(from, a)), 0);
      return sum + to - from - covered;
    },
    0
  );
}

const tenthsOf = (minutes) => Math.round(minutes / MINUTES_PER_TENTH);

// { work, salary, other, events, eventCount, sleep, free, over, days } in hours,
// one decimal, for `days` days. work = salary + other. `over` is how many hours
// work + events + sleep go past them (0 when it fits); free never goes below 0.
export function timeSplit(shifts = [], events = [], { sleepPerNight = DEFAULT_SLEEP, days = 7 } = {}) {
  const worked = shifts.filter((s) => s.status !== "cancelled");
  const minutesOf = (list) => list.reduce((sum, s) => sum + Number(s.planned_minutes || 0), 0);

  const work = tenthsOf(minutesOf(worked));
  const salary = tenthsOf(minutesOf(worked.filter((s) => s.pay_type === "salary")));
  const booked = tenthsOf(eventMinutes(events, worked));
  const sleep = sleepPerNight * days * 10;
  const left = days * 24 * 10 - work - booked - sleep;

  return {
    work: work / 10,
    salary: salary / 10,
    other: (work - salary) / 10,
    events: booked / 10,
    eventCount: events.length,
    sleep: sleep / 10,
    free: Math.max(0, left) / 10,
    over: Math.max(0, -left) / 10,
    days,
  };
}

// "40h", "25.5h", "0h": one decimal, ".0" dropped
export function formatHours(hours) {
  return `${Number(Number(hours || 0).toFixed(1))}h`;
}

export const PARTS = [
  { key: "work", label: "Work" },
  { key: "events", label: "Events" },
  { key: "sleep", label: "Sleep" },
  { key: "free", label: "Free" },
];

// The ring's pieces clockwise from 12 o'clock, as { key, start, length } in
// percent of the circle. Parts with no hours are left out. An over-scheduled
// week is scaled to fit, so nothing is ever negative.
export function ringSegments(hours) {
  const parts = PARTS.map(({ key }) => ({ key, hours: hours[key] })).filter((p) => p.hours > 0);
  const sum = parts.reduce((total, p) => total + p.hours, 0);
  let start = 0;
  return parts.map(({ key, hours: h }) => {
    const segment = { key, start, length: (h / sum) * 100 };
    start += segment.length;
    return segment;
  });
}

// What the middle of the ring says for the picked part. An over-scheduled week
// or month says so whichever part is picked. `period` is "week" or "month".
export function centerView(hours, key = "work", period = "week") {
  const details = [];
  if (key === "work" && hours.salary > 0 && hours.other > 0) {
    details.push(`${formatHours(hours.salary)} salary`, `${formatHours(hours.other)} other`);
  }
  if (key === "events") details.push(`${hours.eventCount} this ${period}`);
  if (key === "free" && hours.over === 0) details.push(`about ${formatHours(hours.free / hours.days)} a day`);
  if (hours.over > 0) details.push(`${formatHours(hours.over)} over`);
  return { key, amount: formatHours(hours[key]), label: key, details };
}
