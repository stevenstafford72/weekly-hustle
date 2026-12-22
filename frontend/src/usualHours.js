// A salary job's usual hours (jobs.usual_start / usual_end, "HH:MM:SS" from the
// API). One tap on the job in the day-lane pop-up adds a shift with them.
// Unit-tested in usualHours.test.js.

import { DAY, toHHMM } from "./timePicker";

// "08:00:00" -> 480; anything missing -> null
export function timeToMinutes(time) {
  if (typeof time !== "string" || !/^\d{2}:\d{2}/.test(time)) return null;
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

// { startMin, length } for a job that has usual hours, else null. An end that is
// earlier than the start means the shift runs past midnight.
export function usualHours(job) {
  const startMin = timeToMinutes(job?.usual_start);
  const endMin = timeToMinutes(job?.usual_end);
  if (startMin === null || endMin === null || startMin === endMin) return null;
  return { startMin, length: (endMin - startMin + DAY) % DAY };
}

// The hours one tap adds for this job: only a salary job that has usual hours.
// Any other job (or a salary job without them) goes through the hours step.
export function oneTapHours(job) {
  return job?.pay_type === "salary" ? usualHours(job) : null;
}

// "" when the form's two pickers are fine (both set, both empty), else a message.
// Values are minutes since midnight, or "" for Not set.
export function validateUsualHours(startMin, endMin) {
  const hasStart = startMin !== "";
  const hasEnd = endMin !== "";
  if (hasStart !== hasEnd) return "Set both usual times, or leave both empty.";
  if (hasStart && startMin === endMin) return "Usual start and end must be different.";
  return "";
}

// What the form sends. PUT /jobs overwrites the whole job, so both fields go out
// every time (null clears them).
export function usualHoursPayload(startMin, endMin) {
  if (startMin === "" || endMin === "") return { usual_start: null, usual_end: null };
  return { usual_start: toHHMM(startMin), usual_end: toHHMM(endMin) };
}
