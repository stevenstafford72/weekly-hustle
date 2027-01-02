import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import TimeReport from "./TimeReport";
import { timeSplit } from "./time";

const shift = (hours, pay_type = "hourly") => ({ planned_minutes: hours * 60, pay_type });
const render = (shifts, props = {}) =>
  renderToStaticMarkup(
    <TimeReport hours={timeSplit(shifts)} sleepPerNight={7} periodStart="2026-12-28" {...props} />
  );

describe("TimeReport", () => {
  it("is titled Time Breakdown with work picked to begin with", () => {
    const html = render([shift(40), shift(25.5)]);

    expect(html).toContain(">Time Breakdown</h2>");
    expect(html).toContain(">65.5h</div>");
    expect(html).toContain(">work</div>");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain("translateX(0%)");
  });

  it("has a button for each of the four parts", () => {
    const html = render([shift(40)]);

    for (const word of ["Work", "Events", "Sleep", "Free"]) {
      expect(html).toContain(`${word}</button>`);
    }
  });

  it("draws only the parts that have hours", () => {
    const parts = [...render([shift(40)]).matchAll(/tr-segment tr-part--(\w+)/g)].map((m) => m[1]);
    expect(parts).toEqual(["work", "sleep", "free"]);
  });

  it("breaks work into salary and other when picked", () => {
    const html = render([shift(32, "salary"), shift(8)], { initialSelected: "work" });

    expect(html).toContain(">40h</div>");
    expect(html).toContain(">32h salary</div>");
    expect(html).toContain(">8h other</div>");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("tr-part--sleep is-dimmed");
  });

  it("slides the pill to the picked part", () => {
    expect(render([], { initialSelected: "free" })).toContain("translateX(300%)");
  });

  it("offers the sleep stepper only when sleep is picked", () => {
    expect(render([])).not.toContain("/night");

    const html = render([], { initialSelected: "sleep" });
    expect(html).toContain("7h/night");
    expect(html).toContain('aria-label="Less sleep"');
    expect(html).toContain('aria-label="More sleep"');
  });

  it("labels the ring for screen readers", () => {
    expect(render([shift(40), shift(25.5)])).toContain(
      'aria-label="Time this week: 53.5 hours free, 65.5 work, 0 events, 49 sleep, out of 168"'
    );
  });

  it("turns amber and says how far over when over-scheduled", () => {
    const html = render([shift(125)], { initialSelected: "free" });

    expect(html).toContain("tr-amount--over");
    expect(html).toContain(">0h</div>");
    expect(html).toContain(">6h over</div>");
    expect(html).toContain("Over-scheduled by 6 hours");
  });

  it("shows a ring-sized placeholder while loading", () => {
    const html = render([], { loading: true });

    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("tr-sk-ring");
    expect(html).not.toContain("119h");
  });
});

describe("TimeReport for a month", () => {
  it("says month and counts the month's hours", () => {
    const html = renderToStaticMarkup(
      <TimeReport hours={timeSplit([], [], { days: 31 })} sleepPerNight={7} periodStart="2027-01-01" period="month" />
    );

    expect(html).toContain('aria-label="Time this month"');
    expect(html).toContain("out of 744");
  });
});
