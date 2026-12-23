import { describe, expect, it } from "vitest";
import { describeDays, toggleDay, validateSchedule } from "./workDays";

describe("toggleDay", () => {
  it("adds a day and keeps the list sorted", () => {
    expect(toggleDay([0, 4], 2)).toEqual([0, 2, 4]);
  });

  it("removes a day that is already there", () => {
    expect(toggleDay([0, 2, 4], 2)).toEqual([0, 4]);
  });
});

describe("validateSchedule", () => {
  it("is fine with no days, or days and both times", () => {
    expect(validateSchedule([], "", "")).toBe("");
    expect(validateSchedule([0], 480, 960)).toBe("");
  });

  it("asks for hours when days are picked without them", () => {
    expect(validateSchedule([0], "", "")).not.toBe("");
    expect(validateSchedule([0], 480, "")).not.toBe("");
  });
});

describe("describeDays", () => {
  it("lists the days in week order", () => {
    expect(describeDays([4, 0, 2])).toBe("Mon, Wed, Fri");
  });

  it("says Every day for all seven and nothing for none", () => {
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(describeDays([])).toBe("");
    expect(describeDays(undefined)).toBe("");
  });
});
