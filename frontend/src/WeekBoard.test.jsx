import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import WeekBoard from "./WeekBoard";

// Week of Mon 2026-12-14; Friday is the 18th
const weekOf = new Date("2026-12-14T00:00:00");
const shifts = [
  { id: 1, shift_date: "2026-12-18", start_time: "09:00:00", end_time: "13:00:00", planned_minutes: 240, job_name: "Sams Club", job_color: "#4b4fd9", pay: "80.00" },
  { id: 2, shift_date: "2026-12-18", start_time: "19:00:00", end_time: "23:00:00", planned_minutes: 240, job_name: "Valet", job_color: null, pay: "60.00" },
];
const events = [
  { id: 7, event_date: "2026-12-18", start_time: "17:30:00", planned_minutes: 60, title: "Doctor appointment", color: null },
  { id: 8, event_date: "2026-12-19", start_time: "10:00:00", planned_minutes: 90, title: "Study session", color: "#2f64b8" },
];
const render = (props = {}) => renderToStaticMarkup(<WeekBoard weekOf={weekOf} shifts={shifts} events={events} {...props} />);

describe("WeekBoard events", () => {
  it("shows an event as an amber card with its title and time range", () => {
    const html = render();
    expect(html).toContain("card--event");
    expect(html).toContain("Doctor appointment");
    expect(html).toContain("5:30 – 6:30");
    expect(html).toContain('<span class="ampm"> PM</span>');
  });

  it("sorts an event between the shifts around it", () => {
    const html = render();
    const order = ["Sams Club", "Doctor appointment", "Valet"].map((t) => html.indexOf(t));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((i) => i > -1)).toBe(true);
  });

  it("puts each event on its own day", () => {
    const html = render({ events: [events[1]] });
    expect(html.indexOf("Study session")).toBeGreaterThan(html.indexOf("Sams Club"));
  });

  it("gives an event with a saved color that color as its fill", () => {
    expect(render()).toContain("--event-fill:#2f64b8");
  });

  it("has a delete button named for the event", () => {
    expect(render()).toContain('aria-label="Delete Doctor appointment"');
  });

  it("never shows money on an event card", () => {
    const eventCard = render({ shifts: [] }).match(/card card--event.*?<\/div><\/div>/s)[0];
    expect(eventCard).not.toContain("$");
  });

  it("still draws shift cards the same way, with no events", () => {
    const html = render({ events: [] });
    expect(html).not.toContain("card--event");
    expect(html).toContain("card--hustle");
    expect(html).toContain("card--plain");
  });
});

describe("WeekBoard pop-up placement", () => {
  const columns = (html) => [...html.matchAll(/<div class="(column[^"]*)"/g)].map((m) => m[1]);

  it("opens Friday, Saturday and Sunday pop-ups to the left, Monday to Thursday to the right", () => {
    const classes = columns(render());
    expect(classes).toHaveLength(7);
    expect(classes.map((c) => c.includes("opens-left"))).toEqual([false, false, false, false, true, true, true]);
  });

  it("marks no lane open until a pop-up is open", () => {
    expect(columns(render()).some((c) => c.includes("is-open"))).toBe(false);
  });
});
