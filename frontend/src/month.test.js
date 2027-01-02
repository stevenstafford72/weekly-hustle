import { describe, expect, it } from "vitest";
import {
  addMonths,
  calendarSources,
  dayMarks,
  monthForWeek,
  monthLabel,
  monthRange,
  monthStartOf,
  monthWeeks,
} from "./month";

describe("month dates", () => {
  it("knows the first day, the length and the neighbors of a month", () => {
    expect(monthStartOf(new Date(2027, 0, 20))).toBe("2027-01-01");
    expect(monthRange("2027-02-01")).toEqual({ start: "2027-02-01", end: "2027-02-28", days: 28 });
    expect(addMonths("2026-12-01", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-01", -1)).toBe("2026-12-01");
  });

  it("covers the month with whole Monday to Sunday weeks", () => {
    const weeks = monthWeeks("2027-01-01"); // a Friday

    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toBe("2026-12-28");
    expect(weeks[4][6]).toBe("2027-01-31");
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(monthWeeks("2027-02-01")).toHaveLength(4); // Feb 2027 starts on a Monday
  });

  it("names the month", () => {
    expect(monthLabel("2027-01-01")).toBe("January 2027");
    expect(monthLabel("2027-09-01", true)).toBe("Sep 2027");
  });

  it("opens on today's month from this week, else on the week's own month", () => {
    const today = new Date(2027, 0, 2);
    expect(monthForWeek("2026-12-28", today)).toBe("2027-01-01");
    expect(monthForWeek("2026-11-30", today)).toBe("2026-12-01");
  });
});

const jobs = [
  { id: 1, name: "Courier", pay_type: "hourly", color: "#0e7c86" },
  { id: 2, name: "Office", pay_type: "salary", color: null },
  { id: 3, name: "Unused", pay_type: "hourly", color: "#2f64b8" },
];
const shift = (job_id, day, extra = {}) => ({ job_id, shift_date: `2027-01-${day}`, ...extra });

describe("calendarSources", () => {
  it("lists salary first, events last, and only what has dates", () => {
    const sources = calendarSources(
      [shift(1, "04"), shift(2, "05"), shift(3, "06", { status: "cancelled" })],
      [{ event_date: "2027-01-07" }],
      jobs
    );

    expect(sources.map((s) => s.label)).toEqual(["Office", "Courier", "Events"]);
    expect(sources[0].color).toBeNull();
    expect(sources[1].color).toBe("#0e7c86");
  });
});

describe("dayMarks", () => {
  const events = [
    { id: 7, title: "Dentist", event_date: "2027-01-04" },
    { id: 8, title: "Class", event_date: "2027-01-04" },
  ];
  const sources = calendarSources([shift(1, "04"), shift(2, "04"), shift(2, "05")], events, jobs);

  it("gives salary a line and every other job and event its own dot", () => {
    const { lines, dots } = dayMarks("2027-01-04", sources, events);

    expect(lines.map((l) => l.label)).toEqual(["Office"]);
    expect(dots.map((d) => d.label)).toEqual(["Courier", "Dentist", "Class"]);
  });

  it("keeps a salary job's place on days it is off", () => {
    expect(dayMarks("2027-01-06", sources, events)).toEqual({ lines: [null], dots: [] });
  });
});
