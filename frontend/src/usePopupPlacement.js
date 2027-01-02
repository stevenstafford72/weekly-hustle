import { useEffect, useLayoutEffect } from "react";
import { popPosition } from "./popPosition";

// Puts a position:fixed pop-up next to its anchor with all of it on screen, so it
// never makes the page longer. It doesn't follow the anchor: scrolling or
// resizing calls `onClose`. `shown` is falsy when closed; a new value re-places it.
export default function usePopupPlacement(anchorRef, popRef, shown, onClose) {
  // measured and placed before it is painted
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const pop = popRef.current;
    if (!shown || !anchor || !pop) return;
    const { top, left } = popPosition(
      anchor.getBoundingClientRect(),
      { width: pop.offsetWidth, height: pop.offsetHeight },
      { width: document.documentElement.clientWidth, height: window.innerHeight }
    );
    pop.style.top = `${top}px`;
    pop.style.left = `${left}px`;
  }, [anchorRef, popRef, shown]);

  const open = Boolean(shown);
  useEffect(() => {
    if (!open) return undefined;
    window.addEventListener("scroll", onClose);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("scroll", onClose);
      window.removeEventListener("resize", onClose);
    };
  }, [open, onClose]);
}
