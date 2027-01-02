import { describe, expect, it } from "vitest";
import {
  centerView,
  clampSleep,
  formatHours,
  loadSleep,
  ringSegments,
  saveSleep,
  timeSplit,
} from "./time";

const shift = (hours, extra = {}) => ({ planned_minutes: hours * 60, ...extra });
const at = (start, hours, date = "2026-12-28") => ({
  shift_date: date,
  start_time: start,
  planned_minutes: hours * 60,
});
const event = (start, hours, date = "2026-12-28") => ({
  event_date: date,
  start_time: start,
  planned_minutes: hours * 60,
});

describe("timeSplit", () => {
  it("splits a normal week into work, events, sleep and free", () => {
    const hours = timeSplit([shift(40, { pay_type: "salary" }), shift(8, { pay_type: "hourly" })], [event("18:00", 3)]);

    expect(hours).toEqual({
      work: 48,
      salary: 40,
      other: 8,
      events: 3,
      eventCount: 1,
      sleep: 49,
      free: 68,
      over: 0,
      days: 7,
    });
  });

  it("gives 119h free in an empty week", () => {
    expect(timeSplit()).toMatchObject({ work: 0, events: 0, sleep: 49, free: 119, over: 0 });
  });

  it("skips cancelled shifts", () => {
    expect(timeSplit([shift(8), shift(8, { status: "cancelled" })]).work).toBe(8);
  });

  it("counts an event during a shift as work only", () => {
    const shifts = [at("09:00:00", 8)];
    // 16:00-19:00 against work until 17:00: two hours are the event's own
    expect(timeSplit(shifts, [event("16:00:00", 3)])).toMatchObject({ work: 8, events: 2 });
    expect(timeSplit(shifts, [event("10:00", 1)])).toMatchObject({ events: 0, eventCount: 1 });
  });

  it("follows an overnight shift into the next day", () => {
    const shifts = [at("22:00", 8)];
    expect(timeSplit(shifts, [event("05:00", 2, "2026-12-29")]).events).toBe(1);
  });

  it("counts overlapping events once", () => {
    expect(timeSplit([], [event("10:00", 2), event("11:00", 2)]).events).toBe(3);
  });

  it("uses the sleep the user picked", () => {
    expect(timeSplit([], [], { sleepPerNight: 4 })).toMatchObject({ sleep: 28, free: 140 });
    expect(timeSplit([], [], { sleepPerNight: 8 })).toMatchObject({ sleep: 56, free: 112 });
  });

  it("shows 0h free and the overage when the week is over-scheduled", () => {
    // 125h of work + 49h of sleep = 174h, 6h over
    expect(timeSplit([shift(125)])).toMatchObject({ free: 0, over: 6 });
  });

  it("always adds up to 168 when it fits", () => {
    for (const minutes of [1, 7, 59, 61, 100, 4000, 7001]) {
      const h = timeSplit([{ planned_minutes: minutes }], [event("01:00", 1.3)]);
      expect(Math.round((h.work + h.events + h.sleep + h.free) * 10)).toBe(1680);
    }
  });
});

describe("sleep setting", () => {
  const storage = (value) => {
    const saved = { "sleep-hours": value };
    return { getItem: (k) => saved[k] ?? null, setItem: (k, v) => (saved[k] = v) };
  };

  it("stays between 4 and 8 hours, 7 when unset", () => {
    expect([clampSleep(2), clampSleep(12), clampSleep(6), clampSleep(null), clampSleep("x")]).toEqual([4, 8, 6, 7, 7]);
  });

  it("is saved and read back", () => {
    const store = storage();
    expect(loadSleep(store)).toBe(7);
    saveSleep(5, store);
    expect(loadSleep(store)).toBe(5);
  });

  it("survives blocked storage", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadSleep(blocked)).toBe(7);
    expect(() => saveSleep(5, blocked)).not.toThrow();
  });
});

describe("formatHours", () => {
  it("drops .0 and keeps one decimal", () => {
    expect(formatHours(40)).toBe("40h");
    expect(formatHours(25.5)).toBe("25.5h");
    expect(formatHours(12.96)).toBe("13h");
    expect(formatHours(0)).toBe("0h");
  });
});

describe("ringSegments", () => {
  it("goes work, events, sleep, free around the whole circle", () => {
    const parts = ringSegments(timeSplit([shift(40)], [event("18:00", 2)]));

    expect(parts.map((p) => p.key)).toEqual(["work", "events", "sleep", "free"]);
    expect(parts[0].start).toBe(0);
    parts.slice(1).forEach((p, i) => expect(p.start).toBeCloseTo(parts[i].start + parts[i].length));
    expect(parts.reduce((sum, p) => sum + p.length, 0)).toBeCloseTo(100);
  });

  it("leaves out parts with no hours, also when over-scheduled", () => {
    expect(ringSegments(timeSplit()).map((p) => p.key)).toEqual(["sleep", "free"]);
    expect(ringSegments(timeSplit([shift(125)])).map((p) => p.key)).toEqual(["work", "sleep"]);
  });
});

describe("centerView", () => {
  const hours = timeSplit(
    [shift(32, { pay_type: "salary" }), shift(8, { pay_type: "per_gig" })],
    [event("18:00", 2)]
  );

  it("shows work with nothing picked", () => {
    expect(centerView(hours)).toEqual({ key: "work", amount: "40h", label: "work", details: ["32h salary", "8h other"] });
  });

  it("breaks down the picked part", () => {
    expect(centerView(hours, "events")).toMatchObject({ amount: "2h", details: ["1 this week"] });
    expect(centerView(hours, "free")).toMatchObject({ amount: "77h", details: ["about 11h a day"] });
    expect(centerView(hours, "sleep")).toMatchObject({ amount: "49h", details: [] });
  });

  it("does not split work that is all one kind", () => {
    expect(centerView(timeSplit([shift(8)]), "work").details).toEqual([]);
  });

  it("says how far over an over-scheduled week is, on every part", () => {
    for (const key of ["work", "sleep", "free"]) {
      expect(centerView(timeSplit([shift(125)]), key).details).toContain("6h over");
    }
  });
});

describe("a month", () => {
  const hours = timeSplit([shift(160)], [event("18:00", 3)], { days: 31 });

  it("splits all 744 hours of a 31-day month", () => {
    expect(hours).toMatchObject({ work: 160, events: 3, sleep: 217, free: 364 });
  });

  it("counts events this month and free time per day", () => {
    expect(centerView(hours, "events", "month").details).toEqual(["1 this month"]);
    expect(centerView(hours, "free", "month").details).toEqual(["about 11.7h a day"]);
  });
});
