import { describe, expect, it } from "vitest";
import { moneyText, shiftMoneyPayload, validateMoneyText } from "./shiftMoney";

describe("validateMoneyText", () => {
  it("accepts empty and amounts of 0 or more", () => {
    expect(validateMoneyText("", "Tips")).toBe("");
    expect(validateMoneyText("0", "Tips")).toBe("");
    expect(validateMoneyText("85.5", "Tips")).toBe("");
  });

  it("rejects negatives and words, naming the field", () => {
    expect(validateMoneyText("-1", "Tips")).toBe("Tips must be 0 or more.");
    expect(validateMoneyText("abc", "What I made")).toBe("What I made must be 0 or more.");
  });
});

describe("moneyText", () => {
  it("starts empty for nothing or zero, else the number", () => {
    expect(moneyText(null)).toBe("");
    expect(moneyText(0)).toBe("");
    expect(moneyText(12.25)).toBe("12.25");
  });
});

describe("shiftMoneyPayload", () => {
  it("saving an amount completes the shift", () => {
    expect(shiftMoneyPayload("85.5", "10", "planned")).toEqual({ pay_amount: 85.5, tips: 10, status: "completed" });
  });

  it("clearing the amount on a completed shift puts it back to planned", () => {
    expect(shiftMoneyPayload("", "", "completed")).toEqual({ pay_amount: null, tips: 0, status: "planned" });
  });

  it("leaves status alone for a planned shift with no amount, and for a cancelled one", () => {
    expect(shiftMoneyPayload("", "", "planned")).toEqual({ pay_amount: null, tips: 0 });
    expect(shiftMoneyPayload("50", "", "cancelled")).toEqual({ pay_amount: 50, tips: 0 });
  });
});
