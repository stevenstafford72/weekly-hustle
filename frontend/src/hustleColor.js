// Colors for side-hustle shift cards. Each job keeps its own color in the
// database (jobs.color); main jobs get the quiet card instead. The pure
// functions are unit-tested in hustleColor.test.js.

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

// Which look a shift card gets. Only a job explicitly marked as not a hustle
// is a quiet "main" card; anything else (including missing data) is colored.
export function cardKind(shift) {
  return shift.is_hustle === false ? "main" : "hustle";
}

// First palette color no job uses yet (for a new job), else the first color.
export function nextFreeColor(jobs) {
  const used = new Set(jobs.map((j) => j.color?.toLowerCase()));
  return (HUSTLE_COLORS.find((c) => !used.has(c.value)) ?? HUSTLE_COLORS[0]).value;
}

// Relative luminance (0 black .. 1 white) of a #rrggbb color
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// CSS variables for a filled card: the job's color, with white text, or dark
// text when the color is pale (old jobs may hold amber or gray). A missing or
// invalid color uses the default.
export function hustleCardVars(color) {
  const fill = typeof color === "string" && HEX.test(color) ? color : DEFAULT_HUSTLE_COLOR;
  // white text gets 4.5:1 on anything darker than this luminance
  const darkText = luminance(fill) > 0.18;
  return {
    "--hustle-fill": fill,
    "--hustle-ink": darkText ? "#15161a" : "#ffffff",
    "--hustle-ink-muted": darkText ? "rgba(21, 22, 26, 0.8)" : "rgba(255, 255, 255, 0.95)",
  };
}
