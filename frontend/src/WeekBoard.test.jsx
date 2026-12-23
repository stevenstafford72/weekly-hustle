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

  it("is a button named for the event and its time, that opens the change panel", () => {
    const html = render();
    expect(html).toContain('aria-label="Doctor appointment, 5:30 – 6:30 PM. Change or remove"');
    expect(html).toMatch(/<button[^>]*class="card card--event"/);
    expect(html).toContain('aria-expanded="false"');
  });

  it("no longer has the hover-only delete x", () => {
    expect(render()).not.toContain("card-delete");
  });

  it("never shows money on an event card", () => {
    const eventCard = render({ shifts: [] }).match(/card card--event.*?<\/button>/s)[0];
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

describe("WeekBoard phone week strip", () => {
  const friday = new Date("2026-12-18T12:00:00");
  const outsideWeek = new Date("2027-01-20T12:00:00");
  const stripButtons = (html) => [...html.matchAll(/<button[^>]*class="strip-day[^"]*"[^>]*>.*?<\/button>/g)].map((m) => m[0]);
  const pressed = (html) => stripButtons(html).filter((b) => b.includes('aria-pressed="true"'));

  it("has one button per day, Monday to Sunday", () => {
    const buttons = stripButtons(render({ today: friday }));
    expect(buttons).toHaveLength(7);
    expect(buttons[0]).toContain(">Mon<");
    expect(buttons[6]).toContain(">Sun<");
  });

  it("shows today when today is in the week", () => {
    const html = render({ today: friday });
    expect(pressed(html)).toHaveLength(1);
    expect(pressed(html)[0]).toContain("Friday 18");
    expect(html).toContain("Today, Friday");
    expect(html.match(/column[^"]*is-shown/g)).toHaveLength(1);
  });

  it("shows Monday when today is in another week", () => {
    const html = render({ today: outsideWeek });
    expect(pressed(html)).toHaveLength(1);
    expect(pressed(html)[0]).toContain("Monday 14");
    expect(html).not.toContain("Today,");
  });

  it("draws a dot per card in the job's color, amber for an event", () => {
    const fridayButton = stripButtons(render({ today: friday })).find((b) => b.includes("Friday 18"));
    expect(fridayButton.match(/<i /g)).toHaveLength(3);
    expect(fridayButton).toContain("strip-dot strip-dot--hustle");
    expect(fridayButton).toContain("--hustle-fill:#4b4fd9");
    expect(fridayButton).toContain("strip-dot strip-dot--event");
    expect(fridayButton).toContain('class="strip-dot"'); // a plain job: the quiet dot
  });

  it("never draws more than three dots a day", () => {
    const busy = [...shifts, ...[3, 4, 5].map((id) => ({ ...shifts[0], id: 20 + id }))];
    const fridayButton = stripButtons(render({ today: friday, shifts: busy })).find((b) => b.includes("Friday 18"));
    expect(fridayButton.match(/<i /g)).toHaveLength(3);
    expect(fridayButton).toContain("6 planned");
  });

  it("says how much is planned that day, or that nothing is", () => {
    const html = render({ today: friday });
    expect(html).toContain("9h planned"); // 4h + 4h shifts and a 1h event
    expect(html).toContain("1h 30m planned"); // Saturday's event
    expect(html).toContain("Nothing planned");
  });
});

describe("WeekBoard paydays", () => {
  // Dec 14 2026 is a Monday, so Thursday is the 17th
  const payday = {
    job_id: 2, job_name: "Sams Club", date: "2026-12-17", pay_type: "hourly",
    gross_cents: 100000, estimate_cents: 84000, take_home_cents: 84000, taken_out_cents: 16000,
    basis: "take_home_share", received: false,
  };
  const lanes = (html) => html.split('class="column').slice(1);

  it("puts a payday chip in the lane of its day only", () => {
    const withChip = lanes(render({ paydays: [payday] })).filter((lane) => lane.includes("payday-chip"));

    expect(withChip).toHaveLength(1);
    expect(withChip[0]).toContain("Sams Club · ~$840");
    expect(withChip[0]).toContain("Thursday");
  });

  it("has no chip when there are no paydays", () => {
    expect(render()).not.toContain("payday-chip");
  });

  it("shows what was entered with a check mark once received", () => {
    const html = render({ paydays: [{ ...payday, received: true, take_home_cents: 85000 }] });

    expect(html).toContain("Sams Club · $850 ✓");
    expect(html).toContain("is-received");
  });

  it("gives the strip day a payday dot and still shows at most three dots", () => {
    const busy = [
      ...shifts,
      { id: 90, job_id: 1, job_name: "A", shift_date: "2026-12-17", start_time: "08:00:00", planned_minutes: 60 },
      { id: 91, job_id: 1, job_name: "B", shift_date: "2026-12-17", start_time: "09:00:00", planned_minutes: 60 },
      { id: 92, job_id: 1, job_name: "C", shift_date: "2026-12-17", start_time: "10:00:00", planned_minutes: 60 },
    ];
    const html = render({ paydays: [payday], shifts: busy, today: new Date("2026-12-17T12:00:00") });
    const thursday = html.split("<button").find((b) => b.includes("strip-day") && b.includes("Thursday 17"));

    expect(thursday).toContain("strip-dot--payday");
    expect((thursday.match(/<i /g) || []).length).toBe(3);
  });
});
