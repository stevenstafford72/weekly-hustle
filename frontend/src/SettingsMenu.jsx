import { useEffect, useRef, useState } from "react";
import { Settings } from "lucide-react";
import ThemeToggle from "./ThemeToggle";
import "./SettingsMenu.css";

/*
  The gear in the top right, next to the light/dark button. It opens a small
  menu: who is signed in, the light/dark switch, Manage hustles and Sign out. More settings go here later.

  Escape, a click outside or picking an item closes it.
*/
export default function SettingsMenu({ email, onManageHustles, onSignOut, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    function handleDown(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    function handleKey(e) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handleDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function pick(action) {
    setOpen(false);
    action?.();
  }

  return (
    <div className="settings-menu" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="week-navigation-button"
        aria-label="Settings"
        title="Settings"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="settings-menu-list"
        onClick={() => setOpen((v) => !v)}
      >
        <Settings />
      </button>

      {open && (
        <div id="settings-menu-list" className="settings-menu-list" role="menu">
          {email && <p className="settings-menu-email">{email}</p>}
          <ThemeToggle />
          <button
            type="button"
            role="menuitem"
            className="settings-menu-item"
            onClick={() => pick(onManageHustles)}
          >
            Manage hustles
          </button>
          {onSignOut && (
            <button type="button" role="menuitem" className="settings-menu-item" onClick={() => pick(onSignOut)}>
              Sign out
            </button>
          )}
        </div>
      )}
    </div>
  );
}
