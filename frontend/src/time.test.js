import { describe, expect, it } from "vitest";
import { formatHours, pieSlices, slicePath, weekHours } from "./time";

const shift = (hours, extra = {}) => ({ planned_minutes: hours * 60, ...extra });

describe("weekHours", () => {
  it("splits a normal week: 65.5h of work leaves 53.5h free", () => {
    // 40h of salary work plus 25.5h of hustles
    const shifts = [shift(8), shift(8), shift(8), shift(8), shift(8), shift(10), shift(8), shift(7.5)];
    expect(weekHours(shifts)).toEqual({ work: 65.5, sleep: 49, free: 53.5, over: 0 });
  });

  it("gives 119h free in an empty week", () => {
    expect(weekHours([])).toEqual({ work: 0, sleep: 49, free: 119, over: 0 });
  });

  it("uses each shift's planned_minutes, including shifts without times", () => {
    expect(weekHours([{ planned_minutes: 90, start_time: null, end_time: null }]).work).toBe(1.5);
  });

  it("counts an overnight shift once, by its planned length", () => {
    expect(weekHours([{ planned_minutes: 480, start_time: "22:00", end_time: "06:00" }]).work).toBe(8);
  });

  it("skips cancelled shifts", () => {
    expect(weekHours([shift(8), shift(8, { status: "cancelled" })]).work).toBe(8);
  });

  it("shows 0h free and the overage when the week is over-scheduled", () => {
    // 125h of work + 49h of sleep = 174h, 6h over
    const hours = weekHours([shift(125)]);
    expect(hours.free).toBe(0);
    expect(hours.over).toBe(6);
  });

  it("always adds up to 168 when it fits", () => {
    for (const minutes of [1, 7, 59, 61, 100, 4000, 7001]) {
      const { work, sleep, free } = weekHours([{ planned_minutes: minutes }]);
      expect(Math.round((work + sleep + free) * 10)).toBe(1680);
    }
  });

  it("takes sleep as an option for a future setting", () => {
    expect(weekHours([], { sleepHours: 56 }).free).toBe(112);
  });
});

describe("formatHours", () => {
  it("drops .0 and keeps one decimal", () => {
    expect(formatHours(40)).toBe("40h");
    expect(formatHours(25.5)).toBe("25.5h");
    expect(formatHours(53.5)).toBe("53.5h");
    expect(formatHours(0)).toBe("0h");
  });

  it("rounds to one decimal", () => {
    expect(formatHours(12.34)).toBe("12.3h");
    expect(formatHours(12.96)).toBe("13h");
  });
});

describe("pieSlices", () => {
  const hours = { free: 53.5, work: 65.5, sleep: 49, over: 0 };

  it("goes free, work, sleep clockwise from 12 o'clock", () => {
    const slices = pieSlices(hours);
    expect(slices.map((s) => s.key)).toEqual(["free", "work", "sleep"]);
    expect(slices[0].start).toBe(0);
    expect(slices[0].end).toBeCloseTo((53.5 / 168) * 360, 5); // about 115 degrees
  });

  it("has no gaps and ends at exactly 360", () => {
    const slices = pieSlices(hours);
    slices.slice(1).forEach((s, i) => expect(s.start).toBe(slices[i].end));
    expect(slices.at(-1).end).toBe(360);
  });

  it("leaves out a slice with no hours", () => {
    expect(pieSlices({ free: 119, work: 0, sleep: 49 }).map((s) => s.key)).toEqual(["free", "sleep"]);
  });

  it("scales an over-scheduled week to the circle, never negative", () => {
    const slices = pieSlices(weekHours([shift(125)]));
    expect(slices.map((s) => s.key)).toEqual(["work", "sleep"]);
    expect(slices.every((s) => s.end > s.start)).toBe(true);
    expect(slices.at(-1).end).toBe(360);
  });

  it("is empty when there is nothing to draw", () => {
    expect(pieSlices({ free: 0, work: 0, sleep: 0 })).toEqual([]);
  });
});

describe("slicePath", () => {
  it("starts at the centre and arcs from 12 o'clock", () => {
    // a quarter turn: from the top (70, 11.5) to the right (128.5, 70)
    expect(slicePath(70, 70, 58.5, 0, 90)).toBe("M70 70 L70.00 11.50 A58.5 58.5 0 0 1 128.50 70.00 Z");
  });

  it("marks arcs over half a circle as large", () => {
    expect(slicePath(70, 70, 58.5, 0, 200)).toContain("0 1 1");
  });

  it("draws a single full slice as a closed circle", () => {
    const path = slicePath(70, 70, 58.5, 0, 360);
    expect(path.match(/A/g)).toHaveLength(2);
    expect(path.endsWith("Z")).toBe(true);
  });
});
