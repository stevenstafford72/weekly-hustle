import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PaydayPanel from "./PaydayPanel";

const noop = () => {};
const estimate = {
  job_id: 2, job_name: "Sams Club", date: "2026-12-31", pay_type: "hourly",
  gross_cents: 100000, estimate_cents: 84000, take_home_cents: 84000, taken_out_cents: 16000,
  basis: "take_home_share", received: false,
};
const render = (payday = estimate) =>
  renderToStaticMarkup(<PaydayPanel payday={payday} onSave={noop} onClear={noop} onClose={noop} />);

describe("PaydayPanel", () => {
  it("is a dialog named for the job and the day", () => {
    const html = render();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-label="Sams Club payday, Thu, Dec 31"');
  });

  it("splits the estimate into before taxes, taken out and take-home", () => {
    const html = render();
    expect(html).toContain("Before taxes (est.)");
    expect(html).toContain("$1,000");
    expect(html).toContain("Taken out (16%)");
    expect(html).toContain("Take-home (est.)");
    expect(html).toContain("$840");
  });

  it("an estimate has Save but nothing to clear", () => {
    const html = render();
    expect(html).toContain(">Save<");
    expect(html).not.toContain(">Clear<");
  });

  it("a received payday starts on what was entered and can be cleared", () => {
    const html = render({ ...estimate, received: true, take_home_cents: 85050 });
    expect(html).toContain('value="850.5"');
    expect(html).toContain(">Clear<");
    expect(html).not.toContain("(est.)");
  });

  it("a salary asks only for what you took home", () => {
    const html = render({ ...estimate, pay_type: "salary" });
    expect(html).toContain("What I took home");
    expect(html).not.toContain("Before taxes <span");
  });
});
