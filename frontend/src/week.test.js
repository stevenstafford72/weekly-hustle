import { describe, expect, it } from "vitest";
import { DAY_NAMES, getWeekRange, getWeekStart, toDateString } from "./week";

// Local-time dates, so the tests don't depend on the machine's time zone
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 30);

describe("DAY_NAMES", () => {
  it("runs Monday to Sunday", () => {
    expect(DAY_NAMES[0]).toBe("Mon");
    expect(DAY_NAMES[6]).toBe("Sun");
    expect(DAY_NAMES).toHaveLength(7);
  });
});

describe("toDateString", () => {
  it("pads month and day", () => {
    expect(toDateString(at(2026, 3, 5))).toBe("2026-03-05");
  });
});

describe("getWeekStart", () => {
  it("puts a Sunday at the end of its week, not the start of the next", () => {
    // 2026-12-20 is a Sunday
    expect(toDateString(getWeekStart(at(2026, 12, 20)))).toBe("2026-12-14");
  });

  it("returns the same day for a Monday", () => {
    expect(toDateString(getWeekStart(at(2026, 12, 14)))).toBe("2026-12-14");
  });

  it("returns the Monday before for a midweek day", () => {
    expect(toDateString(getWeekStart(at(2026, 12, 16)))).toBe("2026-12-14");
  });

  it("resets the time to midnight", () => {
    const start = getWeekStart(at(2026, 12, 18, 23));
    expect([start.getHours(), start.getMinutes(), start.getSeconds(), start.getMilliseconds()])
      .toEqual([0, 0, 0, 0]);
  });

  it("does not change the date passed in", () => {
    const date = at(2026, 12, 18);
    getWeekStart(date);
    expect(toDateString(date)).toBe("2026-12-18");
  });
});

describe("getWeekRange", () => {
  it("covers Monday to Sunday when given a Sunday", () => {
    expect(getWeekRange(at(2026, 12, 20))).toEqual({ start: "2026-12-14", end: "2026-12-20" });
  });

  it("crosses a month and a year boundary", () => {
    expect(getWeekRange(at(2026, 12, 31))).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(getWeekRange(at(2027, 1, 3))).toEqual({ start: "2026-12-28", end: "2027-01-03" });
  });
});
