import { describe, expect, it } from "vitest";
import { authErrorMessage, cooldownLeft, isValidEmail } from "./auth";

describe("isValidEmail", () => {
  it.each(["a@b.co", "  steve@example.com  ", "first.last+tag@mail.example.org"])("accepts %j", (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each(["", "   ", "steve", "steve@", "@example.com", "steve@example", "a b@c.de", null, undefined])(
    "rejects %j",
    (email) => {
      expect(isValidEmail(email)).toBe(false);
    }
  );
});

describe("cooldownLeft", () => {
  it("is 0 when nothing was sent", () => {
    expect(cooldownLeft(null, 5000)).toBe(0);
  });

  it("counts down whole seconds, rounding up", () => {
    expect(cooldownLeft(0, 0)).toBe(60);
    expect(cooldownLeft(0, 1)).toBe(60);
    expect(cooldownLeft(0, 1000)).toBe(59);
    expect(cooldownLeft(0, 59_001)).toBe(1);
  });

  it("is 0 once the time is up and never negative", () => {
    expect(cooldownLeft(0, 60_000)).toBe(0);
    expect(cooldownLeft(0, 90_000)).toBe(0);
  });

  it("accepts a different total", () => {
    expect(cooldownLeft(0, 0, 10)).toBe(10);
  });
});

describe("authErrorMessage", () => {
  it("explains the email rate limit", () => {
    expect(authErrorMessage({ status: 429, message: "email rate limit exceeded" })).toMatch(/Too many emails/);
    expect(authErrorMessage({ message: "For security purposes, you can only request this after 42 seconds." })).toMatch(
      /Too many emails/
    );
  });

  it("explains a bad address", () => {
    expect(authErrorMessage({ message: "Unable to validate email address: invalid format" })).toMatch(/email address/);
  });

  it("explains a network failure", () => {
    expect(authErrorMessage({ message: "Failed to fetch" })).toMatch(/connection/);
  });

  it("never shows raw technical text", () => {
    expect(authErrorMessage({ message: "AuthApiError: 500 db trigger exploded" })).toBe(
      "Something went wrong. Please try again."
    );
    expect(authErrorMessage(null)).toBe("Something went wrong. Please try again.");
  });
});
