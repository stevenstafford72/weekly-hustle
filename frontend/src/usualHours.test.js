import { describe, expect, it } from "vitest";
import { oneTapHours, timeToMinutes, usualHours, usualHoursPayload, validateUsualHours } from "./usualHours";

describe("timeToMinutes", () => {
  it("reads HH:MM:SS and HH:MM", () => {
    expect(timeToMinutes("08:00:00")).toBe(480);
    expect(timeToMinutes("16:30")).toBe(990);
  });

  it("is null when there is no time", () => {
    expect(timeToMinutes(null)).toBeNull();
    expect(timeToMinutes(undefined)).toBeNull();
    expect(timeToMinutes("")).toBeNull();
  });
});

describe("usualHours", () => {
  it("gives the start and the length of the usual shift", () => {
    expect(usualHours({ usual_start: "08:00:00", usual_end: "16:00:00" })).toEqual({ startMin: 480, length: 480 });
  });

  it("handles hours that run past midnight", () => {
    expect(usualHours({ usual_start: "22:00:00", usual_end: "06:00:00" })).toEqual({ startMin: 1320, length: 480 });
  });

  it("is null without both times, or when they are equal", () => {
    expect(usualHours({})).toBeNull();
    expect(usualHours({ usual_start: "08:00:00", usual_end: null })).toBeNull();
    expect(usualHours({ usual_start: "08:00:00", usual_end: "08:00:00" })).toBeNull();
    expect(usualHours(null)).toBeNull();
  });
});

describe("validateUsualHours", () => {
  it("accepts both empty or both set", () => {
    expect(validateUsualHours("", "")).toBe("");
    expect(validateUsualHours(480, 960)).toBe("");
  });

  it("rejects only one time", () => {
    expect(validateUsualHours(480, "")).toMatch(/both/);
    expect(validateUsualHours("", 960)).toMatch(/both/);
  });

  it("rejects the same start and end", () => {
    expect(validateUsualHours(480, 480)).toMatch(/different/);
  });

  it("treats midnight (0) as a real time", () => {
    expect(validateUsualHours(0, 480)).toBe("");
  });
});

describe("usualHoursPayload", () => {
  it("sends both times as HH:MM", () => {
    expect(usualHoursPayload(480, 960)).toEqual({ usual_start: "08:00", usual_end: "16:00" });
  });

  it("sends null for both when not set, so PUT clears them", () => {
    expect(usualHoursPayload("", "")).toEqual({ usual_start: null, usual_end: null });
  });
});

describe("oneTapHours", () => {
  const hours = { usual_start: "08:00:00", usual_end: "16:00:00" };

  it("gives a job's usual hours, whatever its pay type", () => {
    expect(oneTapHours({ pay_type: "salary", ...hours })).toEqual({ startMin: 480, length: 480 });
    expect(oneTapHours({ pay_type: "hourly", ...hours })).toEqual({ startMin: 480, length: 480 });
    expect(oneTapHours({ pay_type: "per_gig", ...hours })).toEqual({ startMin: 480, length: 480 });
  });

  it("is null for a job without usual hours, so it shows the hours step", () => {
    expect(oneTapHours({ pay_type: "salary" })).toBeNull();
    expect(oneTapHours({ pay_type: "hourly" })).toBeNull();
  });
});
