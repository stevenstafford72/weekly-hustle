// Short time labels for the week board cards. Unit-tested in timeLabel.test.js.
//
//   8:00 for 8h    -> "8 – 4 PM"          (under 12h: only the end gets AM/PM)
//   8:00 for 14h   -> "8 AM – 10 PM"      (12h or more: both keep it)
//   10:30 for 2h   -> "10:30 – 12:30 PM"
// The end wraps past midnight, so 11 PM for 4h ends at 3 AM.

const DAY = 24 * 60;

function toMinutes(time) {
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

// minutes since midnight -> "8" or "8:30" (no AM/PM)
function clock(minutes) {
  const m = ((minutes % DAY) + DAY) % DAY;
  const h = Math.floor(m / 60) % 12 || 12;
  return m % 60 ? `${h}:${String(m % 60).padStart(2, "0")}` : `${h}`;
}

function meridiem(minutes) {
  return (((minutes % DAY) + DAY) % DAY) < 720 ? "AM" : "PM";
}

// startTime is "HH:MM" or "HH:MM:SS"; minutes is the planned length.
export function shortRange(startTime, minutes) {
  if (!startTime) return "No time set";
  const start = toMinutes(startTime);
  const end = start + Number(minutes);
  if (Number(minutes) < 720) return `${clock(start)} – ${clock(end)} ${meridiem(end)}`;
  return `${clock(start)} ${meridiem(start)} – ${clock(end)} ${meridiem(end)}`;
}
