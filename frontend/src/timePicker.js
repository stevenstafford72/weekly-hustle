// Clock helpers shared by Add shift and the day-lane pop-up. Times are minutes
// since midnight; the API takes "HH:MM". Unit-tested in timePicker.test.js.

export const DAY = 24 * 60;
export const STEP = 30; // minutes between time options
export const DEFAULT_START = 9 * 60; // 9:00 AM
export const DEFAULT_LENGTH = 8 * 60; // 9:00 AM to 5:00 PM
export const QUICK_LENGTHS = [60, 120, 180, 240, 360, 480];

// Every start time in 30-minute steps: 12:00 AM ... 11:30 PM
export const START_OPTIONS = Array.from({ length: DAY / STEP }, (_, i) => i * STEP);
// Every possible shift length: 30m ... 23h 30m
export const LENGTH_OPTIONS = Array.from({ length: DAY / STEP - 1 }, (_, i) => (i + 1) * STEP);

// minutes since midnight -> "HH:MM" (24h, what the API expects)
export function toHHMM(minutes) {
  const m = ((minutes % DAY) + DAY) % DAY;
  const h = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${h}:${mm}`;
}

// minutes since midnight -> "5:30 PM"
export function formatClock(minutes) {
  const m = ((minutes % DAY) + DAY) % DAY;
  const h = Math.floor(m / 60);
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m % 60).padStart(2, "0")} ${suffix}`;
}

// 90 -> "1h 30m", 120 -> "2h", 45 -> "45m"
export function formatLength(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
