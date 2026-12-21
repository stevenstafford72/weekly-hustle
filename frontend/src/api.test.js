import { afterEach, describe, expect, it, vi } from "vitest";
import { createEvent, createJob, createShift, deleteEvent, getEvents, getLastShift, getWeeklySummary, updateEvent } from "./api";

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

describe("events", () => {
  const event = { title: "Study", event_date: "2026-12-15", start_time: "18:00", planned_minutes: 120 };

  function stubFetch(response) {
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("getEvents asks /events for the week and returns the JSON", async () => {
    const fetchMock = stubFetch({ ok: true, json: async () => [event] });

    await expect(getEvents("2026-12-14", "2026-12-20")).resolves.toEqual([event]);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/events\?start=2026-12-14&end=2026-12-20$/);
  });

  it("getEvents needs both dates", async () => {
    await expect(getEvents("2026-12-14", "")).rejects.toThrow("required");
  });

  it("createEvent posts the event as JSON and returns the saved one", async () => {
    const fetchMock = stubFetch({ ok: true, json: async () => ({ id: 1, ...event }) });

    await expect(createEvent(event)).resolves.toEqual({ id: 1, ...event });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/events$/);
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body)).toEqual(event);
  });

  it("updateEvent puts the event to /events/{id}", async () => {
    const fetchMock = stubFetch({ ok: true, json: async () => ({ id: 7, ...event }) });

    await updateEvent(7, event);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/events\/7$/);
    expect(options.method).toBe("PUT");
  });

  it("deleteEvent sends DELETE to /events/{id}", async () => {
    const fetchMock = stubFetch({ ok: true, json: async () => ({ deleted: 7 }) });

    await expect(deleteEvent(7)).resolves.toEqual({ deleted: 7 });
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
  });

  it.each([
    ["getEvents", () => getEvents("2026-12-14", "2026-12-20")],
    ["createEvent", () => createEvent(event)],
    ["updateEvent", () => updateEvent(1, event)],
    ["deleteEvent", () => deleteEvent(1)],
  ])("%s throws when the request fails", async (_name, call) => {
    stubFetch({ ok: false, status: 422 });
    await expect(call()).rejects.toThrow("422");
  });
});

describe("createShift and createJob return the saved row", () => {
  it("createShift returns the new shift, so Undo knows its id", async () => {
    const saved = { id: 12, job_id: 1, shift_date: "2026-12-18" };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => saved });
    vi.stubGlobal("fetch", fetchMock);

    await expect(createShift({ job_id: 1 })).resolves.toEqual(saved);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/shifts$/);
  });

  it("createJob returns the new job", async () => {
    const saved = { id: 3, name: "Valet" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => saved }));

    await expect(createJob({ name: "Valet" })).resolves.toEqual(saved);
  });

  it("both throw when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));

    await expect(createShift({})).rejects.toThrow("500");
    await expect(createJob({})).rejects.toThrow("500");
  });
});

describe("getLastShift", () => {
  it("asks /jobs/{id}/last-shift for the day and returns the JSON", async () => {
    const last = { shift_date: "2026-12-11", start_time: "17:00:00", end_time: "21:00:00", planned_minutes: 240 };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => last });
    vi.stubGlobal("fetch", fetchMock);

    await expect(getLastShift(4, "2026-12-18")).resolves.toEqual(last);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/jobs\/4\/last-shift\?before=2026-12-18$/);
  });

  it("returns null when there is no history", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => null }));
    await expect(getLastShift(4, "2026-12-18")).resolves.toBeNull();
  });

  it("throws when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(getLastShift(4, "2026-12-18")).rejects.toThrow("500");
  });
});
