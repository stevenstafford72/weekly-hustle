// What the payday chip and its pop-up say. A payday comes from GET /weekly-summary:
// { job_id, job_name, date, pay_type, gross_cents, estimate_cents, take_home_cents,
//   taken_out_cents, basis, received }. Unit-tested in paydayView.test.js.

import { formatMoney } from "./earnings";

export const paydayKey = (p) => `payday-${p.job_id}-${p.date}`;

// "Sams Club · ~$842", or "Sams Club · $842 ✓" once the user entered the check
export function chipText(p) {
  return p.received
    ? `${p.job_name} · ${formatMoney(p.take_home_cents)} ✓`
    : `${p.job_name} · ~${formatMoney(p.estimate_cents)}`;
}

// The three lines of the pop-up, in whole dollars
export function breakdown(p) {
  const gross = p.gross_cents;
  const takenOut = p.taken_out_cents;
  return {
    gross: formatMoney(gross),
    takenOut: formatMoney(takenOut),
    percent: gross > 0 ? Math.round((takenOut / gross) * 100) : null,
    takeHome: formatMoney(p.take_home_cents),
    // basis says what the estimate was built from
    note:
      p.received
        ? "You entered this check."
        : p.basis === "last_check"
          ? "Estimated from your last check."
          : p.basis === "take_home_share"
            ? "Estimated from your shifts and the share you took home last time."
            : "Before taxes. Enter a check and the next ones show what you take home.",
  };
}

// The text a field starts with: the entered amount, else empty (the estimate is the placeholder)
export function startingText(cents) {
  return cents === null || cents === undefined ? "" : String(Math.round(cents) / 100);
}

// The body for PUT /paydays/{job}/{date}; gross is optional
export function paydayPayload(takeHomeText, grossText) {
  const gross = String(grossText ?? "").trim();
  return {
    take_home: Number(String(takeHomeText).trim()),
    ...(gross === "" ? {} : { gross: Number(gross) }),
  };
}
