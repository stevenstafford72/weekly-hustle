// Pure helpers for the login page.

// A light check so an obvious typo is caught before we ask Supabase.
// Supabase still decides what is really valid.
export function isValidEmail(text) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(text ?? "").trim());
}

export const RESEND_SECONDS = 60;

// Whole seconds left before "Resend" works again (0 = ready).
export function cooldownLeft(sentAt, now, total = RESEND_SECONDS) {
  if (sentAt == null) return 0;
  return Math.max(0, Math.ceil(total - (now - sentAt) / 1000));
}

// Supabase's error, in plain words for the person at the screen.
export function authErrorMessage(error) {
  const text = String(error?.message ?? "").toLowerCase();
  if (error?.status === 429 || text.includes("rate limit") || text.includes("too many") || text.includes("seconds")) {
    return "Too many emails sent. Wait a minute, then try again.";
  }
  if (text.includes("invalid") && text.includes("email")) {
    return "That email address doesn't look right.";
  }
  if (text.includes("fetch") || text.includes("network")) {
    return "Can't reach the sign-in service. Check your connection and try again.";
  }
  return "Something went wrong. Please try again.";
}
