import { describe, expect, it } from "vitest";
import {
  DEFAULT_HUSTLE_COLOR,
  HUSTLE_COLORS,
  cardKind,
  hustleCardVars,
  nearestHustleColor,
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

  it("snaps an old pale color to the palette and keeps white text", () => {
    const vars = hustleCardVars("#f2a93b"); // old amber swatch
    expect(vars["--hustle-fill"]).toBe("#b4502a"); // Rust
    expect(vars["--hustle-ink"]).toBe("#ffffff");
    expect(vars["--hustle-ink-muted"]).toBe("rgba(255, 255, 255, 0.95)");
  });

  it("falls back to the default for a missing or invalid color", () => {
    expect(hustleCardVars(null)["--hustle-fill"]).toBe(DEFAULT_HUSTLE_COLOR);
    expect(hustleCardVars("hotpink")["--hustle-fill"]).toBe(DEFAULT_HUSTLE_COLOR);
    expect(hustleCardVars(undefined)["--hustle-fill"]).toBe(DEFAULT_HUSTLE_COLOR);
  });

  it("always uses white text, even with a missing color", () => {
    for (const color of [null, "hotpink", "#ffffff", "#9ca3af"]) {
      expect(hustleCardVars(color)["--hustle-ink"]).toBe("#ffffff");
    }
  });
});

describe("nearestHustleColor", () => {
  it("returns palette colors unchanged, ignoring letter case", () => {
    for (const c of HUSTLE_COLORS) {
      expect(nearestHustleColor(c.value)).toBe(c.value);
      expect(nearestHustleColor(c.value.toUpperCase())).toBe(c.value);
    }
  });

  it("snaps an off-palette color to the closest palette color", () => {
    expect(nearestHustleColor("#f2a93b")).toBe("#b4502a"); // amber -> Rust
    expect(nearestHustleColor("#2f64b9")).toBe("#2f64b8"); // one off -> Ocean
  });

  it("always returns a palette color", () => {
    const palette = HUSTLE_COLORS.map((c) => c.value);
    for (const hex of ["#ffffff", "#000000", "#9ca3af", "#ff00ff"]) {
      expect(palette).toContain(nearestHustleColor(hex));
    }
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
