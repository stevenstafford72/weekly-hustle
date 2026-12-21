import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import DayAdd from "./DayAdd";

const jobs = [
  { id: 1, name: "Sams Club", pay_type: "hourly", color: "#4b4fd9" },
  { id: 2, name: "Momentum", pay_type: "salary", color: null },
  { id: 3, name: "Valet", pay_type: "per_gig", color: "#0e7c86" },
];
const noop = () => {};
const render = (open) =>
  renderToStaticMarkup(
    <DayAdd dateStr="2026-12-18" dayLabel="Friday" jobs={jobs} open={open} onOpen={noop} onClose={noop} onCreateShift={noop} onCreateJob={noop} onAdded={noop} />,
  );

describe("DayAdd", () => {
  it("closed: just the + button, named for its day", () => {
    const html = render(false);
    expect(html).toContain('aria-label="Add to Friday"');
    expect(html).not.toContain("day-add-panel");
  });

  it("open: lists the jobs with salary jobs first and tagged, plus a new-job box", () => {
    const html = render(true);
    expect(html).toContain("Add a shift");
    expect(html.indexOf("Momentum")).toBeLessThan(html.indexOf("Sams Club"));
    expect(html).toContain(">Salary<");
    expect(html).toContain('aria-label="New job name"');
  });

  it("open: never asks for the date and has no Event button yet", () => {
    const html = render(true);
    expect(html.toLowerCase()).not.toContain("date");
    expect(html).not.toContain("Event");
  });
});
