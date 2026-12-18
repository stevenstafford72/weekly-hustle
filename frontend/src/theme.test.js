import { describe, expect, it } from "vitest";
import {
  THEME_KEY,
  isTheme,
  nextTheme,
  readStoredTheme,
  resolveInitialTheme,
} from "./theme";

describe("resolveInitialTheme", () => {
  it("uses the saved choice over the system setting", () => {
    expect(resolveInitialTheme("light", true)).toBe("light");
    expect(resolveInitialTheme("dark", false)).toBe("dark");
  });

  it("follows the system when nothing is saved", () => {
    expect(resolveInitialTheme(null, true)).toBe("dark");
    expect(resolveInitialTheme(null, false)).toBe("light");
  });

  it("ignores invalid saved values", () => {
    expect(resolveInitialTheme("purple", true)).toBe("dark");
    expect(resolveInitialTheme("", false)).toBe("light");
    expect(resolveInitialTheme(undefined, true)).toBe("dark");
  });
});

describe("nextTheme", () => {
  it("flips between light and dark", () => {
    expect(nextTheme("dark")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
  });
});

describe("isTheme", () => {
  it("accepts only light and dark", () => {
    expect(isTheme("light")).toBe(true);
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("Dark")).toBe(false);
    expect(isTheme(null)).toBe(false);
  });
});

describe("readStoredTheme", () => {
  it("reads a valid saved theme", () => {
    const storage = { getItem: (k) => (k === THEME_KEY ? "light" : null) };
    expect(readStoredTheme(storage)).toBe("light");
  });

  it("returns null for junk or missing values", () => {
    expect(readStoredTheme({ getItem: () => "blue" })).toBeNull();
    expect(readStoredTheme({ getItem: () => null })).toBeNull();
  });

  it("returns null when storage throws", () => {
    const storage = {
      getItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readStoredTheme(storage)).toBeNull();
  });
});
