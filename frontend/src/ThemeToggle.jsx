import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { flushSync } from "react-dom";
import {
  applyTheme,
  nextTheme,
  readStoredTheme,
  resolveInitialTheme,
  switchTheme,
} from "./theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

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

  const label = `Switch to ${nextTheme(theme)} mode`;

  return (
    <button
      type="button"
      className="week-navigation-button"
      onClick={toggle}
      aria-label={label}
      title={label}
    >
      {theme === "dark" ? <Sun /> : <Moon />}
    </button>
  );
}

export default ThemeToggle;
