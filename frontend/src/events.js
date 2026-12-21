// Event helpers. Events are blocked time (title, date, start time, length) and
// never carry money, so they stay out of the earnings and time reports.
// Unit-tested in events.test.js.

const DAY = 24 * 60;

// "18:00:00" or "18:00" -> minutes since midnight
function toMinutes(time) {
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

// When an event ends, as "HH:MM". Past midnight it wraps to the next day's clock.
export function eventEnd(event) {
  const end = (toMinutes(event.start_time) + Number(event.planned_minutes)) % DAY;
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}

// One day's shifts and events as a single list, earliest start first. Shifts
// without a time go last. At the same start time a shift comes before an event.
// Each item is { kind: "shift" | "event", item }.
export function dayItems(shifts, events, dateStr) {
  const items = [
    ...shifts.filter((s) => s.shift_date === dateStr).map((item) => ({ kind: "shift", item })),
    ...events.filter((e) => e.event_date === dateStr).map((item) => ({ kind: "event", item })),
  ];
  const start = (entry) => (entry.item.start_time ? toMinutes(entry.item.start_time) : Infinity);
  return items.sort((a, b) => {
    const diff = start(a) - start(b);
    if (diff !== 0 && !Number.isNaN(diff)) return diff;
    return a.kind === b.kind ? 0 : a.kind === "shift" ? -1 : 1;
  });
}
