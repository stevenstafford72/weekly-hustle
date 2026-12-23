import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import EarningsReport from "./EarningsReport";
import { sampleSummary } from "./earnings";

const today = new Date(2026, 11, 18, 12);
const render = (scenario = null, props = {}) =>
  renderToStaticMarkup(
    <EarningsReport summary={sampleSummary("2026-12-14", { today, scenario })} {...props} />
  );

describe("EarningsReport", () => {
  it("shows the D1 numbers for the current week", () => {
    const html = render();
    for (const text of [
      "$549",
      "$180",
      "of $549 made",
      "$369 still to earn",
      "Salary job",
      "$231",
      "a workday",
      "$693 of $1,155 this week",
      "Week total",
      "$1,704",
      "$873",
      "made so far",
    ]) {
      expect(html).toContain(text);
    }
  });

  it("draws the ring a third full", () => {
    const html = render();
    const fraction = Number(/stroke-dasharray="([\d.]+) /.exec(html)[1]) / (2 * Math.PI * 54);
    expect(fraction).toBeCloseTo(0.328, 2);
  });

  it("tags sample data only when asked", () => {
    expect(render()).not.toContain("Sample data");
    expect(render(null, { isSample: true })).toContain("Sample data");
  });

  it("hides the salary section without a salary job", () => {
    const html = render("no-salary");
    expect(html).not.toContain("Salary job");
    expect(html).toContain("$549"); // the total equals the hustles
    expect(html).toContain("$180");
  });

  it("hides the ring when there is only a salary job", () => {
    const html = render("salary-only");
    expect(html).not.toContain("er-ring");
    expect(html).not.toContain("still to earn");
    expect(html).toContain("Salary job");
    expect(html).toContain("$1,155");
  });

  it("says so when no hustle shifts are planned", () => {
    const html = render("empty");
    expect(html).toContain("No hustle shifts planned yet");
    expect(html).not.toContain("Salary job");
    expect(html).not.toContain("er-ring-fill");
  });

  it("shows the real amount when more was made than planned", () => {
    const html = render("over");
    expect(html).toContain("of $549 made");
    expect(html).toContain("$612");
    expect(html).toContain("$63 above plan");
    // ring stays exactly full
    const filled = Number(/stroke-dasharray="([\d.]+) /.exec(html)[1]);
    expect(filled).toBeCloseTo(2 * Math.PI * 54, 1);
  });

  it("shows $0 made in a future week", () => {
    const html = renderToStaticMarkup(
      <EarningsReport summary={sampleSummary("2026-12-21", { today })} />
    );
    expect(html).toContain("<b>$0</b> made so far");
    expect(html).toContain("$549 still to earn");
  });

  it("labels the ring for screen readers", () => {
    expect(render()).toContain('aria-label="$180 of $549 hustle money made"');
  });

  it("shows a skeleton while loading, without numbers", () => {
    const html = renderToStaticMarkup(<EarningsReport summary={null} status="loading" />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("er-skeleton");
    expect(html).not.toContain("$");
  });

  it("shows an error line with a Retry button", () => {
    const html = renderToStaticMarkup(<EarningsReport summary={null} status="error" />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("Couldn&#x27;t load this week&#x27;s earnings.");
    expect(html).toContain(">Retry</button>");
  });
});

describe("EarningsReport paydays", () => {
  const withPaydays = (paydays) => ({
    ...sampleSummary("2026-12-14", { today }),
    paydays,
  });

  it("lists each payday with its job and an estimate", () => {
    const summary = withPaydays([
      { job_id: 1, job_name: "Sams Club", color: null, date: "2026-12-31", estimate_cents: 84000 },
    ]);

    const html = renderToStaticMarkup(<EarningsReport summary={summary} />);

    expect(html).toContain("Payday this week");
    expect(html).toContain("Thu, Dec 31");
    expect(html).toContain("Sams Club");
    expect(html).toContain("about $840");
  });

  it("shows nothing when no payday falls in the week", () => {
    const html = renderToStaticMarkup(<EarningsReport summary={withPaydays([])} />);

    expect(html).not.toContain("Payday");
  });

  it("shows what was entered, with a check mark, once a payday is received", () => {
    const summary = withPaydays([
      { job_id: 1, job_name: "Momentum", color: null, date: "2026-12-31", estimate_cents: 174000, take_home_cents: 180000, received: true },
    ]);

    const html = renderToStaticMarkup(<EarningsReport summary={summary} />);

    expect(html).toContain("$1,800 ✓");
    expect(html).not.toContain("about");
  });
});
