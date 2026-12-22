import { useEffect, useState } from "react";
import "./UndoToast.css";

export const UNDO_SECONDS = 5;

// "Added Sams Club, 5:00 PM – 9:00 PM    Undo", shown for 5 seconds. Pass a new
// `key` for each toast so the timer restarts.
export default function UndoToast({ message, onUndo, onDismiss }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (busy) return;
    // A failed Undo stays long enough to read
    const timer = setTimeout(onDismiss, UNDO_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [busy, error, onDismiss]);

  async function handleUndo() {
    setBusy(true);
    setError("");
    try {
      await onUndo();
      onDismiss();
    } catch {
      setError("Couldn't undo. It may already be gone.");
      setBusy(false);
    }
  }

  return (
    <div className="undo-toast" role="status" aria-live="polite">
      <span className="undo-toast-text">{error || `Added ${message}`}</span>
      {!error && (
        <button type="button" className="undo-toast-btn" onClick={handleUndo} disabled={busy}>
          {busy ? "Undoing..." : "Undo"}
        </button>
      )}
    </div>
  );
}
