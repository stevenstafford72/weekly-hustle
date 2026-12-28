// How a job pays, in the words the app uses. One list for the Manage hustles
// form and the quick "new job" step in the day pop-up. Unit-tested in payTypes.test.js.
//
// The stored values never change (hourly, per_gig, salary); only the label does:
// per_gig is shown as "Per shift".
//   field = which job column the amount is saved in
export const PAY_TYPES = [
  {
    value: "hourly",
    label: "Hourly",
    field: "hourly_rate",
    suffix: "/hr",
    rateLabel: "Hourly rate",
    placeholder: "18.00",
    hint: "Shifts are estimated as hours × your rate.",
  },
  {
    value: "per_gig",
    label: "Per shift",
    field: "hourly_rate",
    suffix: "/hr",
    rateLabel: "About per hour",
    placeholder: "15.00",
    hint: "Paid a different amount each shift (tips, commission, a payout at the end of the day)? Optionally guess what an hour usually earns; it only fills in the estimate until you enter what you actually made.",
  },
  {
    value: "salary",
    label: "Salary",
    field: "salary_amount",
    suffix: "/yr",
    rateLabel: "Yearly salary",
    placeholder: "55000",
    hint: "A day's pay is your yearly salary ÷ 52 weeks ÷ the days you work each week.",
  },
];

export function payTypeInfo(value) {
  return PAY_TYPES.find((p) => p.value === value) ?? PAY_TYPES[0];
}

// "" when the amount is fine (blank or 0 or more), else a message.
export function validateAmount(payType, value) {
  if (value === "" || value == null) return "";
  const n = Number(value);
  if (Number.isFinite(n) && n >= 0) return "";
  return payType === "salary"
    ? "Enter a salary of 0 or more, or leave it blank."
    : "Enter a rate of 0 or more, or leave it blank.";
}

// The two amount fields the API takes: only the one that fits the pay type is
// filled in, the other is null (PUT /jobs overwrites the whole job).
export function amountPayload(payType, { hourly_rate, salary_amount }) {
  const num = (v) => (v === "" || v == null ? null : Number(v));
  return payType === "salary"
    ? { hourly_rate: null, salary_amount: num(salary_amount) }
    : { hourly_rate: num(hourly_rate), salary_amount: null };
}

// "Other" asks what the work is; every other type clears it.
export function jobTypeDetailPayload(jobType, detail) {
  const text = String(detail ?? "").trim();
  return { job_type_detail: jobType === "other" && text ? text : null };
}
