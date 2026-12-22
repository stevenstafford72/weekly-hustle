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

  it("closed: the + is not expanded", () => {
    expect(render(false)).toContain('aria-expanded="false"');
  });

  it("open: the + stays in place under the panel, marked expanded", () => {
    const html = render(true);
    expect(html).toContain('aria-label="Add to Friday"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("day-add-btn is-open");
    expect(html).toContain("day-add-panel");
  });

  it("open: first asks Shift or Event for that day, without asking for a date", () => {
    const html = render(true);
    expect(html).toContain("Add to Friday");
    expect(html).toContain(">Shift<");
    expect(html).toContain(">Event<");
    expect(html.toLowerCase()).not.toContain("date");
  });

  it("does not list jobs until Shift is chosen", () => {
    expect(render(true)).not.toContain("Sams Club");
  });
});
