import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MonthCalendar from "./MonthCalendar";

const jobs = [
  { id: 1, name: "Office", pay_type: "salary", color: null },
  { id: 2, name: "Courier", pay_type: "hourly", color: "#0e7c86" },
];
const shift = (id, job_id, day, extra = {}) => ({
  id,
  job_id,
  job_name: jobs[job_id - 1].name,
  job_color: jobs[job_id - 1].color,
  shift_date: `2027-01-${day}`,
  start_time: "09:00:00",
  planned_minutes: 480,
  status: "planned",
  ...extra,
});
const shifts = [
  ...["04", "05", "06", "07", "08"].map((day, i) => shift(i + 1, 1, day)),
  shift(10, 2, "05", { pay: "120.00", tips: "15.00" }),
];
const events = [{ id: 1, title: "Dentist", event_date: "2027-01-12", start_time: "10:00", planned_minutes: 60 }];
const paydays = [{ job_id: 2, job_name: "Courier", date: "2027-01-15", estimate_cents: 62100 }];

const render = (props) =>
  renderToStaticMarkup(
    <MonthCalendar
      monthStart="2027-01-01"
      shifts={shifts}
      events={events}
      jobs={jobs}
      paydays={paydays}
      today={new Date(2027, 0, 2)}
      {...props}
    />
  );

// the markup of one day's button
const day = (html, label) => html.split("<button").find((part) => part.includes(`aria-label="${label}`));

describe("MonthCalendar", () => {
  it("shows every day of the month's weeks, with today marked and earlier days greyed", () => {
    const html = render();

    expect(html.match(/class="month-day[ "]/g)).toHaveLength(35);
    expect(day(html, "Saturday, January 2")).toContain("is-today");
    expect(day(html, "Friday, January 1")).toContain("is-past");
    expect(day(html, "Sunday, January 3")).not.toContain("is-past");
  });

  it("draws a salary job as one line across its days, not a dot", () => {
    const html = render();

    expect(day(html, "Monday, January 4")).toMatch(/month-line month-color--plain starts"[^>]*data-tip="Office"/);
    expect(day(html, "Friday, January 8")).toContain("month-color--plain ends");
    expect(day(html, "Wednesday, January 6")).not.toContain("month-mark--dot");
  });

  it("gives other jobs and events a dot that names itself on hover, with no text in the day", () => {
    const html = render();

    expect(day(html, "Tuesday, January 5")).toMatch(/month-mark--dot month-color--job"[^>]*data-tip="Courier"/);
    expect(day(html, "Tuesday, January 12")).toContain('data-tip="Dentist"');
    expect(html.replace(/<[^>]*>/g, "|")).not.toContain("|Dentist|");
  });

  it("marks a payday with a money icon", () => {
    const cell = day(render(), "Friday, January 15");

    expect(cell).toContain('data-tip="Payday · Courier · ~$621"');
    expect(cell).toContain("lucide-dollar-sign");
  });

  it("has the color key above the calendar", () => {
    const html = render();

    expect(html.indexOf("month-key")).toBeLessThan(html.indexOf("month-grid"));
    const key = html.split("month-grid")[0];
    for (const text of ["Office", "Courier", "Events", "Payday", "month-swatch"]) expect(key).toContain(text);
  });

  it("says what is on a day for screen readers", () => {
    const html = render();

    expect(html).toContain('aria-label="Tuesday, January 5: Office, Courier"');
    expect(html).toContain('aria-label="Friday, January 15: payday"');
    expect(html).toContain('aria-label="Saturday, January 2: nothing planned"');
  });

  it("lists the tapped day with times, money and tips", () => {
    const html = render({ initialDay: "2027-01-05" });

    for (const text of ["Tue, Jan 5", "9 – 5 PM", "$120", "+ $15 tips", "Open week"]) expect(html).toContain(text);
  });

  it("can open an empty day", () => {
    expect(render({ initialDay: "2027-01-02" })).toContain("Nothing planned");
  });
});
