import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import EarningsBreakdown from "./EarningsBreakdown";
import EarningsReport from "./EarningsReport";
import { sampleSummary } from "./earnings";

const today = new Date(2026, 11, 18, 12);
const render = (scenario = null, props = {}) =>
  renderToStaticMarkup(
    <EarningsReport summary={sampleSummary("2026-12-14", { today, scenario })} {...props} />
  );

const filled = (html) => 100 - Number(/stroke-dashoffset="([\d.]+)"/.exec(html)[1]);

describe("EarningsReport", () => {
  it("shows the projected money in the ring and what is made under it", () => {
    const html = render();

    expect(html).toContain(">$549</div>");
    expect(html).toContain(">$180 earned</div>");
  });

  it("is titled Projected Earnings, also while loading or failed", () => {
    for (const props of [{}, { status: "loading" }, { status: "error" }]) {
      expect(render(null, props)).toContain(">Projected Earnings</h2>");
    }
  });

  it("fills the ring by the share that is made", () => {
    expect(filled(render())).toBeCloseTo(32.8, 1);
  });

  it("leaves salary, paydays and the week total out", () => {
    const summary = {
      ...sampleSummary("2026-12-14", { today }),
      paydays: [{ job_id: 1, job_name: "Sams Club", date: "2026-12-17", estimate_cents: 84000 }],
    };
    const html = renderToStaticMarkup(<EarningsReport summary={summary} />);

    for (const text of ["Salary", "Payday", "Sams Club", "Week total", "$1,704", "$873", "$1,155", "$231"]) {
      expect(html).not.toContain(text);
    }
  });

  it("shows an empty ring when there are no shifts", () => {
    const html = render("empty");

    expect(html).toContain(">$0</div>");
    expect(html).toContain("No shifts yet");
    expect(html).not.toContain("er-ring-fill");
  });

  it("counts a salary-only week as no shifts", () => {
    const html = render("salary-only");

    expect(html).toContain("No shifts yet");
    expect(html).not.toContain("$1,155");
  });

  it("stays exactly full when more was made than planned", () => {
    const html = render("over");

    expect(html).not.toContain("er-ring-caption");
    expect(filled(html)).toBe(100);
  });

  it("drops the made line once the full amount is made", () => {
    // a past week: every shift is made
    const html = renderToStaticMarkup(
      <EarningsReport summary={sampleSummary("2026-12-07", { today })} />
    );

    expect(html).toContain(">$549</div>");
    expect(html).not.toContain("er-ring-caption");
    expect(filled(html)).toBe(100);
  });

  it("marks the ring completed once the full amount is made", () => {
    const html = render("over");

    expect(html).toContain("er-ring--done");
    expect(html).toContain("Completed");
    expect(html).toContain('aria-label="$612 earned of $549 projected, completed"');
  });

  it("is not completed while money is left, or with no shifts", () => {
    for (const html of [render(), render("empty")]) {
      expect(html).not.toContain("er-ring--done");
      expect(html).not.toContain("Completed");
    }
  });

  it("has no fill in a future week", () => {
    const html = renderToStaticMarkup(
      <EarningsReport summary={sampleSummary("2026-12-21", { today })} />
    );

    expect(html).toContain(">$0 earned</div>");
    expect(html).not.toContain("er-ring-fill");
  });

  it("tags sample data only when asked", () => {
    expect(render()).not.toContain("Sample data");
    expect(render(null, { isSample: true })).toContain("Sample data");
  });

  it("labels the ring for screen readers", () => {
    expect(render()).toContain('aria-label="$180 earned of $549 projected"');
  });

  it("shows a skeleton while loading, without numbers", () => {
    const html = renderToStaticMarkup(<EarningsReport summary={null} status="loading" />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("er-sk-ring");
    expect(html).not.toContain("$");
  });

  it("shows an error line with a Retry button", () => {
    const html = renderToStaticMarkup(<EarningsReport summary={null} status="error" />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("Couldn&#x27;t load this week&#x27;s earnings.");
    expect(html).toContain(">Retry</button>");
  });
});

describe("EarningsBreakdown", () => {
  const jobs = [
    { job_id: 1, job_name: "Sams Club", amount_cents: 12000, tips_cents: 1500, tips_on_check: false },
    { job_id: 2, job_name: "Courier", amount_cents: 4200, tips_cents: 0, tips_on_check: false },
  ];
  const draw = (props) =>
    renderToStaticMarkup(
      <EarningsBreakdown jobs={jobs} {...props}>
        <span>ring</span>
      </EarningsBreakdown>
    );

  it("is a closed button over the ring until tapped", () => {
    const html = draw();

    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Sams Club");
  });

  it("lists each job with its amount and tips when open", () => {
    const html = draw({ initialOpen: true });

    for (const text of ["Sams Club", "$120", "+ $15 tips", "Courier", "$42"]) expect(html).toContain(text);
    expect(html.match(/er-pop-tips/g)).toHaveLength(1); // no line for a job without tips
  });

  it("is just the ring when there is nothing to break down", () => {
    expect(draw({ jobs: [] })).toBe("<span>ring</span>");
  });
});
