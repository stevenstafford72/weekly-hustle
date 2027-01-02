// Event helpers. Events are blocked time (title, date, start time, length) and
// never carry money, so they stay out of the earnings report (the time report counts them).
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

const HEX = /^#[0-9a-f]{6}$/i;

// Inline style for an event card. No saved color = solid amber from the theme
// (--event-fill / --event-ink in index.css). A saved color (set by the color
// picker coming later) fills the card, with dark or white text by brightness.
export function eventCardVars(color) {
  if (typeof color !== "string" || !HEX.test(color)) return undefined;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const bright = (r * 299 + g * 587 + b * 114) / 1000 > 150;
  return { "--event-fill": color, "--event-ink": bright ? "#1a1305" : "#ffffff" };
}
