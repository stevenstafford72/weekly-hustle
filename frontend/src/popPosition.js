// Where a pop-up goes so that all of it is on screen: centered under its anchor,
// above it when there is no room below, over it when neither fits. All numbers
// are screen pixels. Unit-tested in popPosition.test.js.

const GAP = 8; // between the anchor and the pop-up
const EDGE = 8; // kept free at the screen's edges

const clamp = (value, space) => Math.max(EDGE, Math.min(value, space - EDGE));

export function popPosition(anchor, pop, screen) {
  const left = clamp(anchor.left + anchor.width / 2 - pop.width / 2, screen.width - pop.width);
  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP - pop.height;

  let top;
  if (below + pop.height <= screen.height - EDGE) top = below;
  else if (above >= EDGE) top = above;
  else top = clamp(anchor.top + anchor.height / 2 - pop.height / 2, screen.height - pop.height);
  return { top, left };
}
