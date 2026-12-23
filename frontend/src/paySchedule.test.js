import { describe, expect, it } from "vitest";
import { formatPayday, paySchedulePayload, validatePaySchedule } from "./paySchedule";

describe("validatePaySchedule", () => {
  it("accepts both set or both empty", () => {
    expect(validatePaySchedule("", "")).toBe("");
    expect(validatePaySchedule("biweekly", "2026-12-31")).toBe("");
  });

  it("rejects only one of the two", () => {
    expect(validatePaySchedule("biweekly", "")).not.toBe("");
    expect(validatePaySchedule("", "2026-12-31")).not.toBe("");
  });
});

describe("paySchedulePayload", () => {
  it("sends both values, or nulls to clear them", () => {
    expect(paySchedulePayload("monthly", "2027-01-15")).toEqual({ pay_frequency: "monthly", next_payday: "2027-01-15" });
    expect(paySchedulePayload("", "")).toEqual({ pay_frequency: null, next_payday: null });
  });
});

describe("formatPayday", () => {
  it("shows the weekday and date of the calendar day", () => {
    expect(formatPayday("2026-12-31")).toBe("Thu, Dec 31");
  });
});
