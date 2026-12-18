import { describe, expect, it, vi } from "vitest";
import {
  REVEAL_MS,
  THEME_KEY,
  blobMaskImage,
  blobPath,
  inkMaskSize,
  revealKeyframes,
  seededRandom,
  isTheme,
  nextTheme,
  readStoredTheme,
  resolveInitialTheme,
  revealRadius,
  shouldAnimate,
  switchTheme,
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

describe("revealRadius", () => {
  it("reaches the farthest corner from each corner", () => {
    const diagonal = Math.hypot(800, 600);
    expect(revealRadius(0, 0, 800, 600)).toBeCloseTo(diagonal);
    expect(revealRadius(800, 600, 800, 600)).toBeCloseTo(diagonal);
    expect(revealRadius(800, 0, 800, 600)).toBeCloseTo(diagonal);
  });

  it("from the center it is half the diagonal", () => {
    expect(revealRadius(400, 300, 800, 600)).toBeCloseTo(500);
  });

  it("from a point near the top-right it covers the bottom-left corner", () => {
    expect(revealRadius(780, 20, 800, 600)).toBeCloseTo(Math.hypot(780, 580));
  });
});

describe("shouldAnimate", () => {
  it("needs View Transitions and no reduced-motion preference", () => {
    expect(shouldAnimate({ hasViewTransitions: true, prefersReducedMotion: false })).toBe(true);
    expect(shouldAnimate({ hasViewTransitions: false, prefersReducedMotion: false })).toBe(false);
    expect(shouldAnimate({ hasViewTransitions: true, prefersReducedMotion: true })).toBe(false);
  });
});

describe("switchTheme", () => {
  const origin = { x: 700, y: 40 };

  function makeEnv({ reducedMotion = false, withTransitions = true } = {}) {
    const animate = vi.fn();
    const transition = {
      ready: Promise.resolve(),
      finished: Promise.resolve(),
    };
    const doc = { documentElement: { animate } };
    if (withTransitions) {
      doc.startViewTransition = vi.fn((cb) => {
        cb();
        return transition;
      });
    }
    const win = {
      innerWidth: 800,
      innerHeight: 600,
      matchMedia: () => ({ matches: reducedMotion }),
    };
    return { doc, win, animate };
  }

  it("just commits when View Transitions are unsupported", async () => {
    const { doc, win, animate } = makeEnv({ withTransitions: false });
    const commit = vi.fn();
    await switchTheme(commit, origin, { doc, win });
    expect(commit).toHaveBeenCalledTimes(1);
    expect(animate).not.toHaveBeenCalled();
  });

  it("just commits when the user prefers reduced motion", async () => {
    const { doc, win, animate } = makeEnv({ reducedMotion: true });
    const commit = vi.fn();
    await switchTheme(commit, origin, { doc, win });
    expect(commit).toHaveBeenCalledTimes(1);
    expect(doc.startViewTransition).not.toHaveBeenCalled();
    expect(animate).not.toHaveBeenCalled();
  });

  it("falls back to a clip-path circle when masks are unsupported", async () => {
    const { doc, win, animate } = makeEnv();
    const commit = vi.fn();
    await switchTheme(commit, origin, { doc, win });
    expect(doc.startViewTransition).toHaveBeenCalledWith(commit);
    expect(commit).toHaveBeenCalledTimes(1);

    const [keyframes, options] = animate.mock.calls[0];
    const radius = revealRadius(700, 40, 800, 600);
    expect(keyframes.clipPath).toEqual([
      "circle(0px at 700px 40px)",
      `circle(${radius}px at 700px 40px)`,
    ]);
    expect(options.pseudoElement).toBe("::view-transition-new(root)");
    expect(options.duration).toBe(REVEAL_MS);
  });

  it("still applies the theme if the transition is skipped", async () => {
    const { doc, win, animate } = makeEnv();
    doc.startViewTransition = vi.fn((cb) => {
      cb();
      return { ready: Promise.reject(new Error("skipped")), finished: Promise.resolve() };
    });
    const commit = vi.fn();
    await switchTheme(commit, origin, { doc, win });
    expect(commit).toHaveBeenCalledTimes(1);
    expect(animate).not.toHaveBeenCalled();
  });

  it("ignores a second click while a transition is running", async () => {
    const { doc, win } = makeEnv();
    let finish;
    const finished = new Promise((r) => (finish = r));
    doc.startViewTransition = vi.fn((cb) => {
      cb();
      return { ready: Promise.resolve(), finished };
    });
    const first = vi.fn();
    const second = vi.fn();
    await switchTheme(first, origin, { doc, win });
    await switchTheme(second, origin, { doc, win });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();

    finish();
    await finished;
    await Promise.resolve();
    const third = vi.fn();
    await switchTheme(third, origin, { doc, win });
    expect(third).toHaveBeenCalledTimes(1);
  });
});

describe("seededRandom", () => {
  it("repeats for the same seed and differs between seeds", () => {
    const a = seededRandom(5);
    const b = seededRandom(5);
    const c = seededRandom(6);
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect([c(), c(), c()]).not.toEqual(first);
    first.forEach((n) => {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    });
  });
});

describe("blobPath", () => {
  it("is deterministic per seed and differs across seeds", () => {
    expect(blobPath(3)).toBe(blobPath(3));
    expect(blobPath(3)).not.toBe(blobPath(17));
  });

  it("is a closed path whose points stay inside the 100x100 box", () => {
    const d = blobPath(17);
    expect(d.startsWith("M")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    const nums = d.match(/-?\d+\.\d+/g).map(Number);
    nums.forEach((n) => {
      expect(n).toBeGreaterThan(-5);
      expect(n).toBeLessThan(105);
    });
  });
});

describe("blobMaskImage", () => {
  it("is a url() data URI holding an SVG path", () => {
    const url = blobMaskImage(3);
    expect(url.startsWith('url("data:image/svg+xml,')).toBe(true);
    expect(decodeURIComponent(url)).toContain("<path d=");
  });
});

describe("inkMaskSize", () => {
  const cases = [
    [0, 0, 800, 600],
    [700, 40, 800, 600],
    [400, 300, 1920, 1080],
    [20, 1060, 1920, 1080],
  ];

  it("covers the farthest corner even at the blob's smallest radius", () => {
    cases.forEach(([x, y, w, h]) => {
      const radius = revealRadius(x, y, w, h);
      // smallest blob radius is 78% of half the mask size
      const smallest = 0.78 * (inkMaskSize(radius) / 2);
      expect(smallest).toBeGreaterThanOrEqual(radius);
    });
  });
});

describe("revealKeyframes", () => {
  const args = { x: 700, y: 40, radius: 900 };

  it("uses a clip-path circle for the circle style", () => {
    const k = revealKeyframes({ ...args, style: "circle" });
    expect(k.clipPath).toEqual([
      "circle(0px at 700px 40px)",
      "circle(900px at 700px 40px)",
    ]);
  });

  it("uses a clip-path circle when masks are unsupported", () => {
    const k = revealKeyframes({ ...args, style: "ink", supportsMask: false });
    expect(k.clipPath).toBeDefined();
  });

  it("grows three blob layers from the button for the ink style", () => {
    const [start, end] = revealKeyframes({ ...args, style: "ink", supportsMask: true });
    expect(start.maskSize).toBe("0px 0px, 0px 0px, 0px 0px");
    expect(start.maskPosition).toBe("700px 40px, 700px 40px, 700px 40px");
    expect(start.maskImage.split("), url(")).toHaveLength(3);

    const full = Math.round(inkMaskSize(900));
    expect(end.maskSize.split(", ")[0]).toBe(`${full}px ${full}px`);
    // the biggest layer's center (position + size / 2) is still the button
    const [px, py] = end.maskPosition.split(", ")[0].split(" ").map(parseFloat);
    expect(Math.abs(px + full / 2 - 700)).toBeLessThanOrEqual(1);
    expect(Math.abs(py + full / 2 - 40)).toBeLessThanOrEqual(1);
  });
});

describe("switchTheme ink", () => {
  it("animates a mask when the browser supports it", async () => {
    const animate = vi.fn();
    const doc = {
      documentElement: { animate },
      startViewTransition: vi.fn((cb) => {
        cb();
        return { ready: Promise.resolve(), finished: Promise.resolve() };
      }),
    };
    const win = {
      innerWidth: 800,
      innerHeight: 600,
      matchMedia: () => ({ matches: false }),
      CSS: { supports: () => true },
    };
    await switchTheme(vi.fn(), { x: 700, y: 40 }, { doc, win, style: "ink" });
    const [keyframes, options] = animate.mock.calls[0];
    expect(Array.isArray(keyframes)).toBe(true);
    expect(keyframes[1].maskSize).toMatch(/px \d+px, /);
    expect(options.pseudoElement).toBe("::view-transition-new(root)");
  });
});
