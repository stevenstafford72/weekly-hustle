import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import CardPanel from "./CardPanel";

const noop = () => {};
const shift = { id: 1, start_time: "08:00:00", planned_minutes: 480 };
const render = (item = shift, title = "Momentum Technology") =>
  renderToStaticMarkup(<CardPanel title={title} item={item} onSave={noop} onRemove={noop} onClose={noop} />);

describe("CardPanel", () => {
  it("is a dialog that shows the full name", () => {
    const html = render();
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-label="Momentum Technology"');
    expect(html).toContain("day-add-title--full");
    expect(html).toContain(">Momentum Technology<");
  });

  it("starts on the card's own start time and length", () => {
    const html = render();
    expect(html).toContain('<option value="480" selected="">8:00 AM</option>'); // start: 8 AM
    expect(html).toContain('<option value="480" selected="">4:00 PM</option>'); // length 8h: ends 4 PM
  });

  it("has Remove and Save", () => {
    const html = render();
    expect(html).toContain(">Remove<");
    expect(html).toContain(">Save<");
  });

  it("keeps a time that is not on the 30-minute steps instead of changing it", () => {
    const html = render({ id: 2, start_time: "17:45:00", planned_minutes: 100 });
    expect(html).toContain('<option value="1065" selected="">5:45 PM</option>');
    expect(html).toContain('<option value="100" selected="">7:25 PM</option>');
  });

  it("falls back to 9 AM for a shift with no time set", () => {
    expect(render({ id: 3, start_time: null, planned_minutes: 60 })).toContain('<option value="540" selected="">9:00 AM</option>');
  });

  it("a shift also asks what I made and tips, filled from what is saved", () => {
    const html = render({ id: 4, job_id: 9, start_time: "08:00:00", planned_minutes: 480, pay_amount: 85.5, tips: 12.25, status: "completed" });
    expect(html).toContain("What I made");
    expect(html).toContain('value="85.5"');
    expect(html).toContain('value="12.25"');
  });

  it("an event (no job) has no money fields", () => {
    expect(render()).not.toContain("What I made");
  });

  it("hides tips for a job without them, unless the shift already has some", () => {
    const base = { id: 5, job_id: 9, start_time: "08:00:00", planned_minutes: 480, pay_amount: null, status: "planned" };

    expect(render({ ...base, tips_paid: "none", tips: 0 })).not.toContain("card-tips");
    expect(render({ ...base, tips_paid: "none", tips: 5 })).toContain("card-tips");
    expect(render({ ...base, tips_paid: "cash", tips: 0 })).toContain("card-tips");
  });
});
