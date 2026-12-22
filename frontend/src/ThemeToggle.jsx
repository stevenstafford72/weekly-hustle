import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import {
  applyTheme,
  nextTheme,
  readStoredTheme,
  resolveInitialTheme,
  switchTheme,
} from "./theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

// The light/dark switch. Lives inside the settings menu (SettingsMenu.jsx).
function ThemeToggle() {
  // index.html already set data-theme before first paint; read it back
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme || "dark"
  );

  // Until the user picks a theme themselves, follow the OS setting live
  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    function onSystemChange(e) {
      if (readStoredTheme()) return;
      const system = resolveInitialTheme(null, e.matches);
      applyTheme(system, { save: false });
      setTheme(system);
    }
    query.addEventListener("change", onSystemChange);
    return () => query.removeEventListener("change", onSystemChange);
  }, []);

  function toggle(e) {
    const next = nextTheme(theme);
    // Reveal from the button's center (keyboard clicks have no pointer position)
    const rect = e.currentTarget.getBoundingClientRect();
    const origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    switchTheme(
      // flushSync so React updates the DOM before the browser snapshots "new"
      () =>
        flushSync(() => {
          applyTheme(next);
          setTheme(next);
        }),
      origin
    );
  }

  const dark = theme === "dark";

  // A switch row for the settings menu: the knob slides to the right in dark mode.
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={dark}
      className="theme-switch"
      onClick={toggle}
    >
      <span className="theme-switch-label">Dark mode</span>
      <span className="theme-switch-track" aria-hidden="true">
        <span className="theme-switch-knob" />
      </span>
    </button>
  );
}

export default ThemeToggle;
