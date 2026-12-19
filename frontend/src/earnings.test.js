import { describe, expect, it } from "vitest";
import {
  formatMoney,
  ringFraction,
  sampleScenario,
  sampleStatus,
  sampleSummary,
  visibleSections,
} from "./earnings";

// Friday 2026-12-18, so the current week starts Monday 2026-12-14
const today = new Date(2026, 11, 18, 12);
const CURRENT = "2026-12-14";

describe("formatMoney", () => {
  it("shows whole dollars with a thousands separator", () => {
    expect(formatMoney(170400)).toBe("$1,704");
    expect(formatMoney(18000)).toBe("$180");
    expect(formatMoney(0)).toBe("$0");
  });

  it("rounds cents only for display", () => {
    expect(formatMoney(23149)).toBe("$231");
    expect(formatMoney(23150)).toBe("$232");
  });

  it("treats missing values as zero", () => {
    expect(formatMoney(undefined)).toBe("$0");
  });
});

describe("ringFraction", () => {
  it("is made divided by planned", () => {
    expect(ringFraction(18000, 54900)).toBeCloseTo(0.328, 3);
  });

  it("stays full when more was made than planned", () => {
    expect(ringFraction(61200, 54900)).toBe(1);
  });

  it("is empty when nothing is planned", () => {
    expect(ringFraction(0, 0)).toBe(0);
    expect(ringFraction(500, 0)).toBe(0);
  });
});

describe("sampleScenario", () => {
  it("reads a known scenario from the query string", () => {
    expect(sampleScenario("?sample=over")).toBe("over");
    expect(sampleScenario("?x=1&sample=empty")).toBe("empty");
  });

  it("ignores unknown or missing values", () => {
    expect(sampleScenario("?sample=bogus")).toBeNull();
    expect(sampleScenario("")).toBeNull();
  });
});

describe("sampleSummary", () => {
  it("matches the D1 design for the current week", () => {
    const s = sampleSummary(CURRENT, { today });
    expect(s.start).toBe("2026-12-14");
    expect(s.end).toBe("2026-12-20");
    expect(s.hustle).toMatchObject({ planned_cents: 54900, made_cents: 18000 });
    expect(s.salary).toMatchObject({ workday_cents: 23100, planned_cents: 115500, made_cents: 69300 });
    expect(s.total).toEqual({ planned_cents: 170400, made_cents: 87300 });
  });

  it("has everything made in a past week", () => {
    const s = sampleSummary("2026-12-07", { today });
    expect(s.hustle.made_cents).toBe(s.hustle.planned_cents);
    expect(s.salary.made_cents).toBe(s.salary.planned_cents);
    expect(s.total.made_cents).toBe(s.total.planned_cents);
  });

  it("has nothing made in a future week", () => {
    const s = sampleSummary("2026-12-21", { today });
    expect(s.hustle.made_cents).toBe(0);
    expect(s.salary.made_cents).toBe(0);
    expect(s.total).toEqual({ planned_cents: 170400, made_cents: 0 });
  });

  it("treats a Sunday as part of the week that started on Monday", () => {
    const sunday = new Date(2026, 11, 20, 9);
    expect(sampleSummary(CURRENT, { today: sunday }).hustle.made_cents).toBe(18000);
  });

  it("has no salary section without a salary job", () => {
    const s = sampleSummary(CURRENT, { today, scenario: "no-salary" });
    expect(s.salary).toBeNull();
    expect(s.total).toEqual({ planned_cents: 54900, made_cents: 18000 });
  });

  it("has only salary when there are no hustle shifts", () => {
    const s = sampleSummary(CURRENT, { today, scenario: "salary-only" });
    expect(s.hustle.shifts).toBe(0);
    expect(s.total.planned_cents).toBe(115500);
  });

  it("can have made more than planned", () => {
    const s = sampleSummary(CURRENT, { today, scenario: "over" });
    expect(s.hustle.made_cents).toBeGreaterThan(s.hustle.planned_cents);
  });

  it("has nothing at all in the empty scenario", () => {
    const s = sampleSummary(CURRENT, { today, scenario: "empty" });
    expect(s.salary).toBeNull();
    expect(s.total).toEqual({ planned_cents: 0, made_cents: 0 });
  });

  it("always adds the parts up to the total", () => {
    for (const scenario of [null, "empty", "no-salary", "salary-only", "over"]) {
      const s = sampleSummary(CURRENT, { today, scenario });
      expect(s.total.planned_cents).toBe(s.hustle.planned_cents + (s.salary?.planned_cents ?? 0));
      expect(s.total.made_cents).toBe(s.hustle.made_cents + (s.salary?.made_cents ?? 0));
    }
  });
});

describe("visibleSections", () => {
  const sections = (scenario) => visibleSections(sampleSummary(CURRENT, { today, scenario }));

  it("shows everything for a normal week", () => {
    expect(sections(null)).toEqual({ ring: true, salary: true, hustleEmpty: false });
  });

  it("hides the salary section without a salary job", () => {
    expect(sections("no-salary")).toEqual({ ring: true, salary: false, hustleEmpty: false });
  });

  it("hides the ring when there is only a salary job", () => {
    expect(sections("salary-only")).toEqual({ ring: false, salary: true, hustleEmpty: false });
  });

  it("shows an empty ring with a hint when there is nothing", () => {
    expect(sections("empty")).toEqual({ ring: true, salary: false, hustleEmpty: true });
  });
});

describe("sampleStatus", () => {
  it("previews loading and error, otherwise is ready", () => {
    expect(sampleStatus("?sample=loading")).toBe("loading");
    expect(sampleStatus("?sample=error")).toBe("error");
    expect(sampleStatus("?sample=over")).toBe("ready");
    expect(sampleStatus("")).toBe("ready");
  });
});
