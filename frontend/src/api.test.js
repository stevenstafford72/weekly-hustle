import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEvent, createJob, createShift, deleteEvent, clearPayday, fillSchedule, getEvents, getLastShift, getWeeklySummary, savePayday, updateEvent, updateShift } from "./api";

// The real client needs project keys; tests control the session instead.
const auth = vi.hoisted(() => ({ getSession: vi.fn(), signOut: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { auth }, signOut: auth.signOut }));

beforeEach(() => {
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null } });
  auth.signOut.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("sign-in token", () => {
  function stubFetch(response) {
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("sends the signed-in user's token as a Bearer header", async () => {
    auth.getSession.mockResolvedValue({ data: { session: { access_token: "tok123" } } });
    const fetchMock = stubFetch({ ok: true, json: async () => [] });

    await getEvents("2026-12-14", "2026-12-20");

    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer tok123");
  });

  it("sends no Authorization header without a session", async () => {
    const fetchMock = stubFetch({ ok: true, json: async () => [] });

    await getEvents("2026-12-14", "2026-12-20");

    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it("only labels a request as JSON when it has a body", async () => {
    const fetchMock = stubFetch({ ok: true, json: async () => ({}) });

    await deleteEvent(1);
    await createEvent({ title: "X" });

    expect(fetchMock.mock.calls[0][1].headers["Content-Type"]).toBeUndefined();
    expect(fetchMock.mock.calls[1][1].headers["Content-Type"]).toBe("application/json");
  });

  it("signs the user out on a 401 and still throws", async () => {
    stubFetch({ ok: false, status: 401 });

    await expect(deleteEvent(1)).rejects.toThrow("401");
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });

  it("does not sign out on other errors", async () => {
    stubFetch({ ok: false, status: 404 });

    await expect(deleteEvent(1)).rejects.toThrow("404");
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});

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

describe("updateShift", () => {
  const changes = { start_time: "10:30", end_time: "14:30", planned_minutes: 240 };

  it("sends only the changes as a PATCH to /shifts/{id} and returns the saved shift", async () => {
    const saved = { id: 7, ...changes };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => saved });
    vi.stubGlobal("fetch", fetchMock);

    await expect(updateShift(7, changes)).resolves.toEqual(saved);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/shifts\/7$/);
    expect(options.method).toBe("PATCH");
    expect(JSON.parse(options.body)).toEqual(changes);
  });

  it("throws on a 404, so the panel can say it could not save", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    await expect(updateShift(7, changes)).rejects.toThrow("404");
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

describe("fillSchedule", () => {
  it("POSTs to /schedule/fill with the user's date", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ created: 3 }) });
    vi.stubGlobal("fetch", fetchMock);

    const result = await fillSchedule("2026-12-23");

    expect(result).toEqual({ created: 3 });
    expect(fetchMock.mock.calls[0][0]).toContain("/schedule/fill?today=2026-12-23");
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
  });
});

describe("getWeeklySummary today", () => {
  it("passes the user's date along when given", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);

    await getWeeklySummary("2026-12-14", "2026-12-20", "2026-12-18");

    expect(fetchMock.mock.calls[0][0]).toMatch(/end=2026-12-20&today=2026-12-18$/);
  });
});

describe("payday entries", () => {
  it("saves what you took home with PUT and clears it with DELETE", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);

    await savePayday(2, "2026-12-31", { take_home: 1740 });
    await clearPayday(2, "2026-12-31");

    expect(fetchMock.mock.calls[0][0]).toContain("/paydays/2/2026-12-31");
    expect(fetchMock.mock.calls[0][1].method).toBe("PUT");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ take_home: 1740 });
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });
});
