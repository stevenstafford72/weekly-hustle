// Colors for shift cards. Each job keeps its own color in the database
// (jobs.color); a job with no color (null) is "Plain" and gets the quiet
// black/white card. The pure functions are unit-tested in hustleColor.test.js.

// Every option keeps white text readable (4.5:1 or better). The brightest
// colors (coral, sun, pink, mint) are held back for events.
export const HUSTLE_COLORS = [
  { value: "#4b4fd9", name: "Indigo" },
  { value: "#2f64b8", name: "Ocean" },
  { value: "#0e7c86", name: "Teal" },
  { value: "#2e7d4f", name: "Forest" },
  { value: "#8b3fa6", name: "Plum" },
  { value: "#b03a6e", name: "Berry" },
  { value: "#b4502a", name: "Rust" },
  { value: "#4a5578", name: "Slate" },
];

export const DEFAULT_HUSTLE_COLOR = HUSTLE_COLORS[0].value;

const HEX = /^#[0-9a-f]{6}$/i;

// Which look a shift card gets: filled with the job's color, or the quiet
// "plain" card when the job has no color.
export function cardKind(shift) {
  return shift.job_color ? "hustle" : "plain";
}

// Salary jobs first (they run on a set schedule and amount), then the rest;
// each group keeps its original (id) order. Returns a new array.
export function sortJobs(jobs) {
  const salary = jobs.filter((j) => j.pay_type === "salary");
  const others = jobs.filter((j) => j.pay_type !== "salary");
  return [...salary, ...others];
}

// The color a new job starts with: salary jobs are Plain (null), everything
// else gets the next unused palette color.
export function defaultColorFor(payType, jobs) {
  return payType === "salary" ? null : nextFreeColor(jobs);
}

// First palette color no job uses yet (for a new job), else the first color.
export function nextFreeColor(jobs) {
  const used = new Set(jobs.map((j) => j.color?.toLowerCase()));
  return (HUSTLE_COLORS.find((c) => !used.has(c.value)) ?? HUSTLE_COLORS[0]).value;
}

function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

// The palette color closest to a #rrggbb color. Palette colors come back
// as they are; anything else (old jobs may hold a pale amber or gray that
// white text can't be read on) snaps to the nearest one. Display only: the
// saved color is unchanged until the job is edited.
export function nearestHustleColor(hex) {
  const match = HUSTLE_COLORS.find((c) => c.value === hex.toLowerCase());
  if (match) return match.value;
  const [r, g, b] = rgb(hex);
  let best = HUSTLE_COLORS[0];
  let bestDistance = Infinity;
  for (const c of HUSTLE_COLORS) {
    const [cr, cg, cb] = rgb(c.value);
    const distance = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (distance < bestDistance) {
      best = c;
      bestDistance = distance;
    }
  }
  return best.value;
}

// CSS variables for a filled card: the job's color (snapped to the palette)
// with white text. A missing or invalid color uses the default.
export function hustleCardVars(color) {
  const fill = typeof color === "string" && HEX.test(color)
    ? nearestHustleColor(color)
    : DEFAULT_HUSTLE_COLOR;
  return {
    "--hustle-fill": fill,
    "--hustle-ink": "#ffffff",
    "--hustle-ink-muted": "rgba(255, 255, 255, 0.95)",
  };
}
