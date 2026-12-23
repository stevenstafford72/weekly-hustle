import { describe, expect, it } from "vitest";
import { formatPayday, hasPaydays, paySchedulePayload, salaryBreakdown, validatePaySchedule } from "./paySchedule";

const TODAY = "2026-12-23";

describe("validatePaySchedule", () => {
  it("has nothing to check without paydays (not set, or paid out each shift)", () => {
    expect(validatePaySchedule("", "", "", "", TODAY)).toBe("");
    expect(validatePaySchedule("per_shift", "", "", "", TODAY)).toBe("");
  });

  it("a schedule needs a last payday that has already happened", () => {
    expect(validatePaySchedule("biweekly", "", "", "", TODAY)).not.toBe("");
    expect(validatePaySchedule("biweekly", "2026-12-31", "", "", TODAY)).not.toBe("");
    expect(validatePaySchedule("biweekly", "2026-12-17", "", "", TODAY)).toBe("");
  });

  it("checks the amounts", () => {
    expect(validatePaySchedule("weekly", "2026-12-17", "-5", "", TODAY)).toMatch(/took home/);
    expect(validatePaySchedule("weekly", "2026-12-17", "800", "abc", TODAY)).toMatch(/Before taxes/);
    expect(validatePaySchedule("weekly", "2026-12-17", "", "1000", TODAY)).not.toBe("");
    expect(validatePaySchedule("weekly", "2026-12-17", "842", "1000", TODAY)).toBe("");
  });
});

describe("paySchedulePayload", () => {
  it("sends everything for a schedule, with numbers", () => {
    expect(paySchedulePayload("biweekly", "2026-12-17", "842", "1000")).toEqual({
      pay_frequency: "biweekly",
      last_payday: "2026-12-17",
      check_take_home: 842,
      check_gross: 1000,
    });
    expect(paySchedulePayload("monthly", "2026-12-01", "", "").check_take_home).toBeNull();
  });

  it("clears the dates and amounts for per shift and not set", () => {
    const cleared = { last_payday: null, check_take_home: null, check_gross: null };
    expect(paySchedulePayload("per_shift", "2026-12-17", "5", "6")).toEqual({ pay_frequency: "per_shift", ...cleared });
    expect(paySchedulePayload("", "2026-12-17", "5", "6")).toEqual({ pay_frequency: null, ...cleared });
  });
});

describe("hasPaydays", () => {
  it("is true for the four schedules only", () => {
    expect(["weekly", "biweekly", "semimonthly", "monthly"].every(hasPaydays)).toBe(true);
    expect(hasPaydays("per_shift")).toBe(false);
    expect(hasPaydays("")).toBe(false);
  });
});

describe("salaryBreakdown", () => {
  it("splits a yearly salary into checks and shows what was taken out", () => {
    expect(salaryBreakdown("60000", "biweekly", "1740")).toEqual({ gross: 2307.69, takenOut: 567.69, percent: 25 });
  });

  it("gives only the gross before a take-home is known, and null when it can't say", () => {
    expect(salaryBreakdown("52000", "weekly", "")).toEqual({ gross: 1000, takenOut: null, percent: null });
    expect(salaryBreakdown("", "weekly", "")).toBeNull();
    expect(salaryBreakdown("52000", "per_shift", "")).toBeNull();
  });
});

describe("formatPayday", () => {
  it("shows the weekday and date of the calendar day", () => {
    expect(formatPayday("2026-12-31")).toBe("Thu, Dec 31");
  });
});
