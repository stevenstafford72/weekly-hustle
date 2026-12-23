import { describe, expect, it } from "vitest";
import { breakdown, chipText, paydayKey, paydayPayload, startingText } from "./paydayView";

const estimate = {
  job_id: 2, job_name: "Sams Club", date: "2026-12-31", pay_type: "hourly",
  gross_cents: 100000, estimate_cents: 84000, take_home_cents: 84000, taken_out_cents: 16000,
  basis: "take_home_share", received: false,
};

describe("chipText", () => {
  it("shows an estimate with a ~", () => {
    expect(chipText(estimate)).toBe("Sams Club · ~$840");
  });

  it("shows what was entered with a check mark", () => {
    expect(chipText({ ...estimate, received: true, take_home_cents: 85000 })).toBe("Sams Club · $850 ✓");
  });
});

describe("breakdown", () => {
  it("splits the check into before taxes, taken out and take-home", () => {
    expect(breakdown(estimate)).toMatchObject({ gross: "$1,000", takenOut: "$160", percent: 16, takeHome: "$840" });
  });

  it("says what the estimate is built from", () => {
    expect(breakdown(estimate).note).toMatch(/share you took home/);
    expect(breakdown({ ...estimate, basis: "last_check" }).note).toMatch(/last check/);
    expect(breakdown({ ...estimate, basis: "before_taxes" }).note).toMatch(/Before taxes/);
    expect(breakdown({ ...estimate, received: true }).note).toMatch(/You entered/);
  });

  it("has no percent for a check of nothing", () => {
    expect(breakdown({ ...estimate, gross_cents: 0, taken_out_cents: 0, take_home_cents: 0 }).percent).toBeNull();
  });
});

describe("paydayKey", () => {
  it("is unique per job and date", () => {
    expect(paydayKey(estimate)).toBe("payday-2-2026-12-31");
  });
});

describe("startingText / paydayPayload", () => {
  it("starts empty or with the entered dollars", () => {
    expect(startingText(null)).toBe("");
    expect(startingText(85050)).toBe("850.5");
  });

  it("sends the take-home, and the gross only when given", () => {
    expect(paydayPayload("1740", "")).toEqual({ take_home: 1740 });
    expect(paydayPayload("842.5", "1000")).toEqual({ take_home: 842.5, gross: 1000 });
  });
});
