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
    const fraction = Number(/stroke-dasharray="([\d.]+) /.exec(html)[1]) / (2 * Math.PI * 70);
    expect(fraction).toBeCloseTo(0.328, 2);
  });

  it("tags sample data only when asked", () => {
    expect(render()).not.toContain("Sample data");
    expect(render(null, { isSample: true })).toContain("Sample data");
  });
});
