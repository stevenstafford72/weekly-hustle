import { describe, expect, it } from "vitest";
import { liftOffset } from "./keepInView";

describe("liftOffset", () => {
  it("does not move a pop-up that fits", () => {
    expect(liftOffset({ top: 200, bottom: 600 }, 800)).toBe(0);
  });

  it("does not move a pop-up that ends exactly at the margin", () => {
    expect(liftOffset({ top: 200, bottom: 788 }, 800)).toBe(0);
  });

  it("lifts it by the overflow, keeping a 12px margin at the bottom", () => {
    expect(liftOffset({ top: 500, bottom: 900 }, 800)).toBe(112);
  });

  it("never lifts it past the top margin", () => {
    // overflow is 312, but only 88px of room above (top 100 - 12)
    expect(liftOffset({ top: 100, bottom: 1100 }, 800)).toBe(88);
  });

  it("does not lift a pop-up that is already above the top margin", () => {
    expect(liftOffset({ top: 4, bottom: 1000 }, 800)).toBe(0);
  });
});
