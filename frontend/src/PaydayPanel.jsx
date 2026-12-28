import { useEffect, useRef, useState } from "react";
import "./AddShiftPortal.css"; // shared form look: .shift-save-btn ...
import "./DayAdd.css"; // the pop-up look: .day-add-panel ...
import { useKeepInView } from "./keepInView";
import { breakdown, paydayPayload, startingText } from "./paydayView";
import { formatPayday } from "./paySchedule";
import { validateMoneyText } from "./shiftMoney";

/*
  The pop-up that opens when a payday chip is tapped: the check split into before
  taxes / taken out / take-home (an estimate until you enter the real one), and the
  fields to enter what you actually took home. Salary has no "before taxes" field.

  onSave(body) and onClear() return a promise; the parent closes this panel when
  they succeed. If one fails, the panel stays open and says so.
*/
export default function PaydayPanel({ payday, onSave, onClear, onClose }) {
  const [takeHome, setTakeHome] = useState(payday.received ? startingText(payday.take_home_cents) : "");
  const [gross, setGross] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panelRef = useRef(null);
  const parts = breakdown(payday);
  const title = `${payday.job_name} payday, ${formatPayday(payday.date)}`;

  useKeepInView(panelRef, error);

  useEffect(() => {
    panelRef.current?.querySelector("input")?.focus({ preventScroll: true });
  }, []);

  // Escape or a tap outside closes it (not while saving); a tap on its own chip is the chip's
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

  function save() {
    if (takeHome.trim() === "") return setError("Enter what you took home.");
    const problem = validateMoneyText(takeHome, "What you took home") || validateMoneyText(gross, "Before taxes");
    if (problem) return setError(problem);
    run(() => onSave(paydayPayload(takeHome, gross)), "Couldn't save the payday. Try again.");
  }

  return (
    <div className="day-add-panel" ref={panelRef} role="dialog" aria-label={title}>
      <div className="day-add-form">
        <p className="day-add-title day-add-title--full">{title}</p>
        <dl className="payday-split">
          <div>
            <dt>Before taxes{payday.received ? "" : " (est.)"}</dt>
            <dd>{parts.gross}</dd>
          </div>
          <div>
            <dt>Taken out{parts.percent === null ? "" : ` (${parts.percent}%)`}</dt>
            <dd>{parts.takenOut}</dd>
          </div>
          <div className="payday-split-total">
            <dt>Take-home{payday.received ? "" : " (est.)"}</dt>
            <dd>{parts.takeHome}</dd>
          </div>
        </dl>
        <p className="hm-hint payday-note">{parts.note}</p>
        <div className="card-money">
          <div className="card-money-field">
            <label htmlFor="payday-take-home" className="shift-label">
              What I took home
            </label>
            <input
              id="payday-take-home"
              className="shift-input"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="$"
              value={takeHome}
              onChange={(e) => setTakeHome(e.target.value)}
              disabled={busy}
            />
          </div>
          {payday.pay_type !== "salary" && (
            <div className="card-money-field">
              <label htmlFor="payday-gross" className="shift-label">
                Before taxes <span className="hm-optional">optional</span>
              </label>
              <input
                id="payday-gross"
                className="shift-input"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="$ on the stub"
                value={gross}
                onChange={(e) => setGross(e.target.value)}
                disabled={busy}
              />
            </div>
          )}
        </div>
        {error && (
          <div className="shift-form-error" role="alert">
            {error}
          </div>
        )}
        <div className="day-add-actions">
          {payday.received && (
            <button
              type="button"
              className="shift-cancel-btn card-remove"
              onClick={() => run(onClear, "Couldn't clear it. Try again.")}
              disabled={busy}
            >
              Clear
            </button>
          )}
          <button type="button" className="shift-save-btn" onClick={save} disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
