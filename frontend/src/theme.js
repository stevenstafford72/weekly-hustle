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
