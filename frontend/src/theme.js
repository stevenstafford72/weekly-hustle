// Theme helpers. The pure functions are unit-tested in theme.test.js; the
// small wrappers below touch the DOM and localStorage.

export const THEME_KEY = "weekly-hustle-theme";

export function isTheme(value) {
  return value === "light" || value === "dark";
}

// A saved choice wins; otherwise follow the OS. Anything invalid is ignored.
export function resolveInitialTheme(stored, systemPrefersDark) {
  if (isTheme(stored)) return stored;
  return systemPrefersDark ? "dark" : "light";
}

export function nextTheme(current) {
  return current === "dark" ? "light" : "dark";
}

export function readStoredTheme(storage = globalThis.localStorage) {
  try {
    const value = storage.getItem(THEME_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null; // storage blocked (private mode, disabled cookies)
  }
}

// Sets data-theme on <html>. Pass save: false to follow the OS without
// recording a user choice.
export function applyTheme(theme, { save = true } = {}) {
  document.documentElement.dataset.theme = theme;
  if (!save) return;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore: the theme still applies for this visit
  }
}

// ---------- ink-reveal transition ----------

export const REVEAL_MS = 550;
const REVEAL_EASING = "cubic-bezier(0.4, 0, 0.2, 1)";

// Radius of the smallest circle centered on (x, y) that covers the whole
// w x h viewport: the distance to the farthest corner.
export function revealRadius(x, y, w, h) {
  return Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
}

export function shouldAnimate({ hasViewTransitions, prefersReducedMotion }) {
  return Boolean(hasViewTransitions) && !prefersReducedMotion;
}

// ---------- ink blob mask ----------

// "ink" grows irregular blobs from the button; "circle" is the plain clip-path
// circle. Flip this to turn the ink effect off.
export const REVEAL_STYLE = "ink";

const BLOB_SEEDS = [3, 17, 41];
// Each layer ends a bit smaller than the biggest so edges poke out unevenly
const LAYER_SCALES = [1, 0.93, 0.86];
// Blob radii stay between this fraction and 1 of the full radius
const BLOB_MIN_RADIUS = 0.78;
// Safety factor: even the blob's pinched points must still cover the corner
const INK_MIN_FILL = 0.7;

// Small deterministic random generator so a seed always gives the same blob
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Closed, smooth, noisy outline inside a 100x100 box (center 50,50, max
// radius 50). Catmull-Rom points turned into cubic Beziers.
export function blobPath(seed, points = 14) {
  const rand = seededRandom(seed);
  const pts = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const r = 50 * (BLOB_MIN_RADIUS + (1 - BLOB_MIN_RADIUS) * rand());
    pts.push([50 + r * Math.cos(angle), 50 + r * Math.sin(angle)]);
  }
  const f = (n) => n.toFixed(2);
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < points; i++) {
    const p0 = pts[(i - 1 + points) % points];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % points];
    const p3 = pts[(i + 2) % points];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return `${d}Z`;
}

export function blobMaskImage(seed) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<path d="${blobPath(seed)}" fill="black"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// Mask size (px) at which a blob, even at its smallest radius, still covers
// everything within `radius` of its center.
export function inkMaskSize(radius) {
  return (2 * radius) / INK_MIN_FILL;
}

// Keyframes for ::view-transition-new(root) growing from (x, y).
export function revealKeyframes({ x, y, radius, style = REVEAL_STYLE, supportsMask = true }) {
  if (style !== "ink" || !supportsMask) {
    return {
      clipPath: [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${radius}px at ${x}px ${y}px)`,
      ],
    };
  }
  const full = inkMaskSize(radius);
  const sizes = LAYER_SCALES.map((s) => full * s);
  const px = (n) => `${Math.round(n)}px`;
  const maskImage = BLOB_SEEDS.map(blobMaskImage).join(", ");
  const start = {
    maskImage,
    maskRepeat: "no-repeat",
    maskSize: sizes.map(() => "0px 0px").join(", "),
    maskPosition: sizes.map(() => `${px(x)} ${px(y)}`).join(", "),
  };
  const end = {
    maskImage,
    maskRepeat: "no-repeat",
    maskSize: sizes.map((s) => `${px(s)} ${px(s)}`).join(", "),
    // top-left of each blob so its center stays on the button while it grows
    maskPosition: sizes.map((s) => `${px(x - s / 2)} ${px(y - s / 2)}`).join(", "),
  };
  return [start, end];
}

let transitionRunning = false;

// Runs commit() (which must update the DOM synchronously) inside a View
// Transition and grows a circle of the new theme out of `origin`. Without
// View Transitions, or with reduced motion, commit() just runs. A click
// during a running transition is ignored.
export function switchTheme(
  commit,
  origin,
  { doc = document, win = window, style = REVEAL_STYLE } = {}
) {
  const animate = shouldAnimate({
    hasViewTransitions: typeof doc.startViewTransition === "function",
    prefersReducedMotion: win.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });

  if (!animate) {
    commit();
    return Promise.resolve();
  }
  if (transitionRunning) return Promise.resolve();

  transitionRunning = true;
  const transition = doc.startViewTransition(commit);
  const { x, y } = origin;
  const radius = revealRadius(x, y, win.innerWidth, win.innerHeight);

  transition.finished
    .catch(() => {})
    .finally(() => {
      transitionRunning = false;
    });

  return transition.ready
    .then(() => {
      doc.documentElement.animate(
        revealKeyframes({
          x,
          y,
          radius,
          style,
          supportsMask: Boolean(win.CSS?.supports?.("mask-image", "none")),
        }),
        {
          duration: REVEAL_MS,
          easing: REVEAL_EASING,
          pseudoElement: "::view-transition-new(root)",
        }
      );
    })
    .catch(() => {}); // transition was skipped; the theme change still happened
}
