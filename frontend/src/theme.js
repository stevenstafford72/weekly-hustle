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

let transitionRunning = false;

// Runs commit() (which must update the DOM synchronously) inside a View
// Transition and grows a circle of the new theme out of `origin`. Without
// View Transitions, or with reduced motion, commit() just runs. A click
// during a running transition is ignored.
export function switchTheme(
  commit,
  origin,
  { doc = document, win = window } = {}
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
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: REVEAL_MS,
          easing: REVEAL_EASING,
          pseudoElement: "::view-transition-new(root)",
        }
      );
    })
    .catch(() => {}); // transition was skipped; the theme change still happened
}
