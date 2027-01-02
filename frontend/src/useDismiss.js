import { useEffect } from "react";

// While `open`, a press outside `ref` or the Escape key calls `onClose`.
export default function useDismiss(ref, open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === "keydown" ? e.key === "Escape" : !ref.current.contains(e.target)) onClose();
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [ref, open, onClose]);
}
