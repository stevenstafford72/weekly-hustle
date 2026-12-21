import { describe, expect, it } from "vitest";
import { dayItems, eventCardVars, eventEnd } from "./events";

describe("eventEnd", () => {
  it("adds the length to the start time", () => {
    expect(eventEnd({ start_time: "18:00:00", planned_minutes: 120 })).toBe("20:00");
    expect(eventEnd({ start_time: "14:30", planned_minutes: 45 })).toBe("15:15");
  });

  it("wraps past midnight", () => {
    expect(eventEnd({ start_time: "23:00:00", planned_minutes: 90 })).toBe("00:30");
  });
});

describe("dayItems", () => {
  const shifts = [
    { id: 1, shift_date: "2026-12-15", start_time: "09:00:00" },
    { id: 2, shift_date: "2026-12-15", start_time: null },
    { id: 3, shift_date: "2026-12-16", start_time: "08:00:00" },
  ];
  const events = [
    { id: 10, event_date: "2026-12-15", start_time: "06:00:00" },
    { id: 11, event_date: "2026-12-15", start_time: "09:00:00" },
    { id: 12, event_date: "2026-12-17", start_time: "10:00:00" },
  ];
  const ids = (list) => list.map((e) => `${e.kind}${e.item.id}`);

  it("keeps only that day and sorts by start time", () => {
    expect(ids(dayItems(shifts, events, "2026-12-15"))).toEqual(["event10", "shift1", "event11", "shift2"]);
  });

  it("puts a shift before an event that starts at the same time", () => {
    const list = dayItems(shifts, [{ id: 11, event_date: "2026-12-15", start_time: "09:00:00" }], "2026-12-15");
    expect(ids(list)).toEqual(["shift1", "event11", "shift2"]);
  });

  it("is empty for a day with nothing", () => {
    expect(dayItems(shifts, events, "2026-12-20")).toEqual([]);
  });

  it("works when there are no events", () => {
    expect(ids(dayItems(shifts, [], "2026-12-16"))).toEqual(["shift3"]);
  });
});

describe("eventCardVars", () => {
  it("is nothing without a saved color, so the theme's amber is used", () => {
    expect(eventCardVars(null)).toBeUndefined();
    expect(eventCardVars(undefined)).toBeUndefined();
    expect(eventCardVars("amber")).toBeUndefined();
  });

  it("fills the card with a saved color and picks readable text", () => {
    expect(eventCardVars("#f2a93b")).toEqual({ "--event-fill": "#f2a93b", "--event-ink": "#1a1305" });
    expect(eventCardVars("#2f64b8")).toEqual({ "--event-fill": "#2f64b8", "--event-ink": "#ffffff" });
  });
});
