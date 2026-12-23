// How often a hustle pays and when the next check lands (jobs.pay_frequency /
// next_payday). The backend works out every payday from them. Unit-tested in
// paySchedule.test.js.

export const PAY_FREQUENCIES = [
  { value: "weekly", label: "Every week" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "semimonthly", label: "Twice a month" },
  { value: "monthly", label: "Once a month" },
];

// "" when fine (both set, or both empty), else a message
export function validatePaySchedule(frequency, nextPayday) {
  if ((frequency === "") !== (nextPayday === "")) {
    return "Pick how often you get paid and the next payday, or leave both empty.";
  }
  return "";
}

// PUT overwrites the whole job, so both go out every time (null clears them)
export function paySchedulePayload(frequency, nextPayday) {
  if (frequency === "" || nextPayday === "") return { pay_frequency: null, next_payday: null };
  return { pay_frequency: frequency, next_payday: nextPayday };
}

// "2026-12-31" -> "Thu, Dec 31" (read as a calendar date, not a moment, so no time zone shift)
export function formatPayday(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
