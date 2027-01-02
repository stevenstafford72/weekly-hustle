import { supabase, signOut } from "./supabase";

const API_URL =  import.meta.env.VITE_API_URL;

/*
  Every call to our backend goes through here. It sends the signed-in user's
  token (the backend scopes all data to that user) and throws on a failed
  request. A 401 means the session is no longer valid: sign out, so the login
  page shows instead of a board that can't load.
*/
async function request(path, { method = "GET", body } = {}) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const { data } = (await supabase?.auth.getSession()) ?? {};
    const token = data?.session?.access_token;
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${API_URL}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 401) {
        await signOut();
    }
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}

export function createJob(job) {
    return request("/jobs", { method: "POST", body: job });
}

export function getJobs() {
    return request("/jobs");
}

export function deleteJob(id) {
    return request(`/jobs/${id}`, { method: "DELETE" });
}

export function updateJob(id, job) {
    return request(`/jobs/${id}`, { method: "PUT", body: job });
}

// Asks the backend to create the shifts of every hustle's weekly schedule, nine
// weeks ahead of `today` (the user's own date, "YYYY-MM-DD"). Resolves to { created }.
export function fillSchedule(today) {
    const params = new URLSearchParams({ today });
    return request(`/schedule/fill?${params.toString()}`, { method: "POST" });
}

// What the user took home on one payday: { take_home, gross? } (dollars).
// 422 if the date is not one of the job's paydays.
export function savePayday(jobId, payDate, body) {
    return request(`/paydays/${jobId}/${payDate}`, { method: "PUT", body });
}

export function clearPayday(jobId, payDate) {
    return request(`/paydays/${jobId}/${payDate}`, { method: "DELETE" });
}

export function createShift(shift) {
    return request("/shifts", { method: "POST", body: shift });
}

export async function getShifts(start, end) {
    if (!start || !end) {
        throw new Error("Start and end dates are required");
    }
    const params = new URLSearchParams({ start, end });
    return request(`/weekly-shifts?${params.toString()}`);
}

// Changes only the fields given (start_time, end_time, planned_minutes, ...).
// 404 for a shift that isn't the signed-in user's.
export function updateShift(id, changes) {
    return request(`/shifts/${id}`, { method: "PATCH", body: changes });
}

export function deleteShift(id) {
    return request(`/shifts/${id}`, { method: "DELETE" });
}

// Planned and made earnings for a week (shape: see earnings.js). The backend
// endpoint does not exist yet (#64), so nothing calls this until it does.
// `today` ("YYYY-MM-DD", the user's own date) decides which shifts count as already made.
export async function getWeeklySummary(start, end, today) {
    if (!start || !end) {
        throw new Error("Start and end dates are required");
    }
    const params = new URLSearchParams({ start, end });
    if (today) params.set("today", today);
    return request(`/weekly-summary?${params.toString()}`);
}

// Events: blocked time with a title, date, start time and length (no money).
export async function getEvents(start, end) {
    if (!start || !end) {
        throw new Error("Start and end dates are required");
    }
    const params = new URLSearchParams({ start, end });
    return request(`/events?${params.toString()}`);
}

export function createEvent(event) {
    return request("/events", { method: "POST", body: event });
}

export function updateEvent(id, event) {
    return request(`/events/${id}`, { method: "PUT", body: event });
}

export function deleteEvent(id) {
    return request(`/events/${id}`, { method: "DELETE" });
}

// The shift whose hours to suggest when planning `before` ("YYYY-MM-DD") for a
// job: { shift_date, start_time, end_time, planned_minutes }, or null if there
// is no history.
export async function getLastShift(jobId, before) {
    const params = new URLSearchParams({ before });
    return request(`/jobs/${jobId}/last-shift?${params.toString()}`);
}
