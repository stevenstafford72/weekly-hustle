import { afterEach, describe, expect, it, vi } from "vitest";
import { getWeeklySummary } from "./api";

afterEach(() => vi.unstubAllGlobals());

describe("getWeeklySummary", () => {
  it("asks /weekly-summary for the week and returns the JSON", async () => {
    const body = { total: { planned_cents: 1 } };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => body });
    vi.stubGlobal("fetch", fetchMock);

    await expect(getWeeklySummary("2026-12-14", "2026-12-20")).resolves.toEqual(body);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/weekly-summary\?start=2026-12-14&end=2026-12-20$/);
  });

  it("throws when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(getWeeklySummary("2026-12-14", "2026-12-20")).rejects.toThrow("500");
  });

  it("needs both dates", async () => {
    await expect(getWeeklySummary("", "2026-12-20")).rejects.toThrow("required");
  });
});
