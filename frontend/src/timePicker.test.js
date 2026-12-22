import { describe, expect, it } from "vitest";
import {
  DAY,
  DEFAULT_LENGTH,
  DEFAULT_START,
  LENGTH_OPTIONS,
  START_OPTIONS,
  formatClock,
  formatLength,
  toHHMM,
} from "./timePicker";

describe("toHHMM", () => {
  it("pads to 24-hour HH:MM", () => {
    expect(toHHMM(0)).toBe("00:00");
    expect(toHHMM(9 * 60 + 5)).toBe("09:05");
    expect(toHHMM(17 * 60)).toBe("17:00");
  });

  it("wraps past midnight", () => {
    expect(toHHMM(22 * 60 + 4 * 60)).toBe("02:00");
    expect(toHHMM(-30)).toBe("23:30");
  });
});

describe("formatClock", () => {
  it("formats 12-hour times with AM and PM", () => {
    expect(formatClock(0)).toBe("12:00 AM");
    expect(formatClock(12 * 60)).toBe("12:00 PM");
    expect(formatClock(17 * 60 + 30)).toBe("5:30 PM");
    expect(formatClock(9 * 60)).toBe("9:00 AM");
  });

  it("wraps past midnight", () => {
    expect(formatClock(DAY + 2 * 60)).toBe("2:00 AM");
  });
});

describe("formatLength", () => {
  it("shows hours and minutes", () => {
    expect(formatLength(45)).toBe("45m");
    expect(formatLength(120)).toBe("2h");
    expect(formatLength(90)).toBe("1h 30m");
  });

  it("reads a 10 PM to 2 AM shift as 4h", () => {
    expect(formatLength(4 * 60)).toBe("4h");
  });
});

describe("options", () => {
  it("offers every half hour of the day to start", () => {
    expect(START_OPTIONS).toHaveLength(48);
    expect(START_OPTIONS[0]).toBe(0);
    expect(START_OPTIONS.at(-1)).toBe(23 * 60 + 30);
  });

  it("offers lengths from 30m to 23h 30m", () => {
    expect(LENGTH_OPTIONS[0]).toBe(30);
    expect(LENGTH_OPTIONS.at(-1)).toBe(23 * 60 + 30);
  });

  it("the default hours are 9:00 AM to 5:00 PM", () => {
    expect(formatClock(DEFAULT_START)).toBe("9:00 AM");
    expect(formatClock(DEFAULT_START + DEFAULT_LENGTH)).toBe("5:00 PM");
  });
});
