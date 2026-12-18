import { describe, expect, it } from "vitest";
import {
  DEFAULT_HUSTLE_COLOR,
  HUSTLE_COLORS,
  cardKind,
  hustleCardVars,
  nextFreeColor,
} from "./hustleColor";

describe("HUSTLE_COLORS", () => {
  it("starts with the default and has no duplicate values", () => {
    expect(HUSTLE_COLORS[0].value).toBe(DEFAULT_HUSTLE_COLOR);
    expect(new Set(HUSTLE_COLORS.map((c) => c.value)).size).toBe(HUSTLE_COLORS.length);
  });

  it("every palette color gets white text", () => {
    for (const c of HUSTLE_COLORS) {
      expect(hustleCardVars(c.value)["--hustle-ink"]).toBe("#ffffff");
    }
  });
});

describe("hustleCardVars", () => {
  it("uses the job's own color as the fill", () => {
    expect(hustleCardVars("#2f64b8")["--hustle-fill"]).toBe("#2f64b8");
  });

  it("switches to dark text on a pale color", () => {
    const vars = hustleCardVars("#f2a93b"); // old amber swatch
    expect(vars["--hustle-ink"]).toBe("#15161a");
    expect(vars["--hustle-ink-muted"]).toContain("21, 22, 26");
  });

  it("falls back to the default for a missing or invalid color", () => {
    expect(hustleCardVars(null)["--hustle-fill"]).toBe(DEFAULT_HUSTLE_COLOR);
    expect(hustleCardVars("hotpink")["--hustle-fill"]).toBe(DEFAULT_HUSTLE_COLOR);
    expect(hustleCardVars(undefined)["--hustle-fill"]).toBe(DEFAULT_HUSTLE_COLOR);
  });
});

describe("nextFreeColor", () => {
  it("returns the first palette color when no job has one", () => {
    expect(nextFreeColor([])).toBe(HUSTLE_COLORS[0].value);
    expect(nextFreeColor([{ color: null }])).toBe(HUSTLE_COLORS[0].value);
  });

  it("skips colors already used, ignoring letter case", () => {
    const jobs = [{ color: HUSTLE_COLORS[0].value.toUpperCase() }, { color: HUSTLE_COLORS[1].value }];
    expect(nextFreeColor(jobs)).toBe(HUSTLE_COLORS[2].value);
  });

  it("starts over when every color is used", () => {
    const jobs = HUSTLE_COLORS.map((c) => ({ color: c.value }));
    expect(nextFreeColor(jobs)).toBe(HUSTLE_COLORS[0].value);
  });
});

describe("cardKind", () => {
  it("is main only for a job explicitly marked not a hustle", () => {
    expect(cardKind({ is_hustle: false })).toBe("main");
  });

  it("is hustle for side hustles", () => {
    expect(cardKind({ is_hustle: true })).toBe("hustle");
  });

  it("is hustle when the field is missing, so old data stays colored", () => {
    expect(cardKind({})).toBe("hustle");
  });
});
