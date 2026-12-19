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
});
