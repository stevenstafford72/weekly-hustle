// "What I made" and tips on a shift's card pop-up. Text in, API fields out.
// Unit-tested in shiftMoney.test.js.

// "" when the text is empty or a non-negative amount, else a message
export function validateMoneyText(text, label) {
  const value = String(text ?? "").trim();
  if (value === "") return "";
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return `${label} must be 0 or more.`;
  return "";
}

// The text a field starts with: nothing for null/0 tips, else the number
export function moneyText(value) {
  return value === null || value === undefined || Number(value) === 0 ? "" : String(Number(value));
}

// The fields PATCH /shifts/{id} gets. A made amount means the shift happened
// (completed); clearing it on a completed shift puts it back to planned.
// A cancelled shift stays cancelled.
export function shiftMoneyPayload(madeText, tipsText, status) {
  const made = String(madeText ?? "").trim();
  const tips = String(tipsText ?? "").trim();
  const payload = {
    pay_amount: made === "" ? null : Number(made),
    tips: tips === "" ? 0 : Number(tips),
  };
  if (status !== "cancelled") {
    if (made !== "") payload.status = "completed";
    else if (status === "completed") payload.status = "planned";
  }
  return payload;
}
