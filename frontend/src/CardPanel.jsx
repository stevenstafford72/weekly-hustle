import { useEffect, useRef, useState } from "react";
import "./AddShiftPortal.css"; // shared form look: .shift-save-btn ...
import "./DayAdd.css"; // the pop-up look: .day-add-panel ...
import TimeFields from "./TimeFields";
import { useKeepInView } from "./keepInView";
import { DEFAULT_START } from "./timePicker";

/*
  The pop-up that opens when a card is tapped: the full name, start and end, and
  Save / Remove. It floats on top of the card (like the add pop-up), so it works
  by touch and never moves the lane. It replaces the hover-only delete x.

  onSave(startMin, length) and onRemove() return a promise; the parent closes
  this panel when they succeed. If one fails, the panel stays open and says so.
*/

function toMinutes(time) {
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

export default function CardPanel({ title, item, onSave, onRemove, onClose }) {
  const [startMin, setStartMin] = useState(item.start_time ? toMinutes(item.start_time) : DEFAULT_START);
  const [length, setLength] = useState(Number(item.planned_minutes));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panelRef = useRef(null);

  useKeepInView(panelRef, error);

  useEffect(() => {
    panelRef.current?.querySelector("select")?.focus({ preventScroll: true });
  }, []);

  // Escape or a tap outside closes it (not while saving). A tap on its own card
  // is left to the card, which toggles the panel.
  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape" && !busy) onClose();
    }
    function handleDown(e) {
      const own = panelRef.current?.parentElement;
      if (!busy && own && !own.contains(e.target)) onClose();
    }
    document.addEventListener("keydown", handleKey);
    document.addEventListener("pointerdown", handleDown);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("pointerdown", handleDown);
    };
  }, [busy, onClose]);

  async function run(action, failure) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err.message || failure);
      setBusy(false);
    }
  }

  return (
    <div className="day-add-panel" ref={panelRef} role="dialog" aria-label={title}>
      <div className="day-add-form">
        <p className="day-add-title day-add-title--full">{title}</p>
        <TimeFields
          idPrefix="card"
          startLabel="Start"
          endLabel="End"
          startMin={startMin}
          length={length}
          onStart={setStartMin}
          onLength={setLength}
          disabled={busy}
        />
        {error && (
          <div className="shift-form-error" role="alert">
            {error}
          </div>
        )}
        <div className="day-add-actions">
          <button
            type="button"
            className="shift-cancel-btn card-remove"
            onClick={() => run(onRemove, "Couldn't remove it. Try again.")}
            disabled={busy}
          >
            Remove
          </button>
          <button
            type="button"
            className="shift-save-btn"
            onClick={() => run(() => onSave(startMin, length), "Couldn't save the change. Try again.")}
            disabled={busy}
          >
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
