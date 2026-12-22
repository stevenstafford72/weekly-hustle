import { useLayoutEffect } from "react";

// Keeps a pop-up on screen. If its bottom edge would run past the viewport
// (minus a 12px margin), it slides up by exactly that much, but never so far
// that its top goes above the margin. The pop-up is positioned over the page,
// so lifting it never moves a lane or a report. Unit-tested in keepInView.test.js.

const MARGIN = 12;

// rect: { top, bottom } of the pop-up at its natural position.
// Returns how many pixels to lift it (0 when it already fits).
export function liftOffset(rect, viewportHeight) {
  const overflow = rect.bottom - (viewportHeight - MARGIN);
  if (overflow <= 0) return 0;
  return Math.min(overflow, Math.max(0, rect.top - MARGIN));
}

// ref: the pop-up's element. `dep` changes when its content changes (each step
// of the add pop-up has a different height).
export function useKeepInView(ref, dep) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    function place() {
      el.style.translate = "0 0"; // measure from the natural position
      const lift = liftOffset(el.getBoundingClientRect(), window.innerHeight);
      if (lift > 0) el.style.translate = `0 ${-lift}px`;
    }

    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [ref, dep]);
}
