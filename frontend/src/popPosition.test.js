import { describe, expect, it } from "vitest";
import { popPosition } from "./popPosition";

const screen = { width: 390, height: 800 };
const pop = { width: 214, height: 150 };
const anchor = (left, top) => ({ left, top, width: 170, height: 170, bottom: top + 170 });

describe("popPosition", () => {
  it("goes centered under the anchor when there is room", () => {
    expect(popPosition(anchor(110, 100), pop, screen)).toEqual({ top: 278, left: 88 });
  });

  it("goes above when the anchor is near the bottom", () => {
    expect(popPosition(anchor(110, 600), pop, screen).top).toBe(442);
  });

  it("stays inside the left and right edges", () => {
    expect(popPosition(anchor(-40, 100), pop, screen).left).toBe(8);
    expect(popPosition(anchor(300, 100), pop, screen).left).toBe(390 - 214 - 8);
  });

  it("lies over the anchor, on screen, when neither side fits", () => {
    const { top } = popPosition(anchor(110, 60), pop, { width: 390, height: 300 });

    expect(top).toBeGreaterThanOrEqual(8);
    expect(top + pop.height).toBeLessThanOrEqual(292);
  });
});
