import { describe, expect, it } from "vitest";
import { PAY_TYPES, amountPayload, jobTypeDetailPayload, payTypeInfo, validateAmount } from "./payTypes";

describe("PAY_TYPES", () => {
  it("keeps the stored values and shows per_gig as Per shift", () => {
    expect(PAY_TYPES.map((p) => [p.value, p.label])).toEqual([
      ["hourly", "Hourly"],
      ["per_gig", "Per shift"],
      ["salary", "Salary"],
    ]);
  });

  it("saves a salary in its own column and the others in hourly_rate", () => {
    expect(PAY_TYPES.map((p) => p.field)).toEqual(["hourly_rate", "hourly_rate", "salary_amount"]);
  });

  it("falls back to the first type for an unknown value", () => {
    expect(payTypeInfo("nonsense").value).toBe("hourly");
  });
});

describe("validateAmount", () => {
  it("accepts blank, zero and positive amounts", () => {
    expect(validateAmount("hourly", "")).toBe("");
    expect(validateAmount("hourly", "0")).toBe("");
    expect(validateAmount("salary", "60000")).toBe("");
  });

  it("rejects negatives and non-numbers, in words that fit the pay type", () => {
    expect(validateAmount("hourly", "-1")).toMatch(/rate/);
    expect(validateAmount("salary", "abc")).toMatch(/salary/);
  });
});

describe("amountPayload", () => {
  const both = { hourly_rate: "18", salary_amount: "60000" };

  it("sends only the hourly rate for an hourly job", () => {
    expect(amountPayload("hourly", both)).toEqual({ hourly_rate: 18, salary_amount: null });
  });

  it("sends only the salary for a salary job", () => {
    expect(amountPayload("salary", both)).toEqual({ hourly_rate: null, salary_amount: 60000 });
  });

  it("sends null for a blank amount", () => {
    expect(amountPayload("per_gig", { hourly_rate: "", salary_amount: "" })).toEqual({ hourly_rate: null, salary_amount: null });
  });
});

describe("jobTypeDetailPayload", () => {
  it("keeps what Other work is, trimmed", () => {
    expect(jobTypeDetailPayload("other", "  Dog walking ")).toEqual({ job_type_detail: "Dog walking" });
  });

  it("clears it for any other type, or when blank", () => {
    expect(jobTypeDetailPayload("retail", "Dog walking")).toEqual({ job_type_detail: null });
    expect(jobTypeDetailPayload("other", "  ")).toEqual({ job_type_detail: null });
  });
});
