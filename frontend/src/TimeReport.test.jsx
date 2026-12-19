import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import TimeReport from "./TimeReport";
import { weekHours } from "./time";

const shift = (hours) => ({ planned_minutes: hours * 60 });
const render = (shifts) => renderToStaticMarkup(<TimeReport hours={weekHours(shifts)} />);

describe("TimeReport", () => {
  it("shows the headline, key and footnote for a normal week", () => {
    const html = render([shift(40), shift(25.5)]);
    for (const text of ["53.5h", "free this week", "65.5h", "work", "49h", "sleep", "Out of 168 hours in a week"]) {
      expect(html).toContain(text);
    }
  });

  it("draws three solid slices in the order free, work, sleep", () => {
    const html = render([shift(40), shift(25.5)]);
    const slices = [...html.matchAll(/tr-slice--(free|work|sleep)"\s+d=/g)].map((m) => m[1]);
    expect(slices).toEqual(["free", "work", "sleep"]);
    expect(html).not.toContain("stroke");
  });

  it("hides the work slice and its key row when there are no shifts", () => {
    const html = render([]);
    expect(html).toContain("119h");
    expect(html).not.toContain("tr-slice--work");
    expect(html).not.toContain(">work<");
  });

  it("labels the pie with every slice for screen readers", () => {
    const html = render([shift(40), shift(25.5)]);
    expect(html).toContain(
      'aria-label="Time this week: 53.5 hours free, 65.5 work, 49 sleep, out of 168"'
    );
  });

  it("leaves work out of the label when there are no shifts", () => {
    expect(render([])).toContain(
      'aria-label="Time this week: 119 hours free, 49 sleep, out of 168"'
    );
  });

  it("shows 0h free and an amber warning when over-scheduled", () => {
    const html = render([shift(125)]); // 125h + 49h sleep = 6h over
    expect(html).toContain("Over-scheduled by 6h");
    expect(html).toContain("tr-free--over");
    expect(html).toContain(">0h<");
    expect(html).toContain("Over-scheduled by 6 hours");
    expect(html).not.toContain('class="tr-slice tr-slice--free"'); // no pie slice for 0h
  });

  it("does not warn when the week fits", () => {
    expect(render([shift(40)])).not.toContain("Over-scheduled");
  });

  it("shows a pie-sized placeholder while loading", () => {
    const html = renderToStaticMarkup(<TimeReport hours={weekHours([])} loading />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("tr-sk-pie");
    expect(html).not.toContain("119h");
  });
});
