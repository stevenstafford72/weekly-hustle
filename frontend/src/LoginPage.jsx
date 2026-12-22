import { useEffect, useState } from "react";
import { authErrorMessage, cooldownLeft, isValidEmail } from "./auth";
import Logo from "./Logo";
import { supabase } from "./supabase";
import "./LoginPage.css";

function GoogleMark() {
  // Google's brand colors are fixed by their guidelines (not theme colors)
  return (
    <svg className="login-google-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/*
  Sign up and sign in are one page: an email gets a sign-in link (a new email
  becomes a new account), or Google. No password in version 1. No theme picker
  here: index.html already starts in the browser's light or dark setting.
*/
export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState("form"); // "form" | "sent"
  const [sentAt, setSentAt] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Tick once a second while a resend is on cooldown
  const wait = cooldownLeft(sentAt, now);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [wait]);

  async function sendLink(e) {
    e?.preventDefault();
    if (busy) return;
    if (!isValidEmail(email)) {
      setError("Enter your email address.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: failure } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (failure) {
      setError(authErrorMessage(failure));
      return;
    }
    const time = Date.now();
    setNow(time);
    setSentAt(time);
    setStep("sent");
  }

  async function google() {
    setError("");
    const { error: failure } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (failure) setError(authErrorMessage(failure));
  }

  function useAnotherEmail() {
    setStep("form");
    setError("");
    setSentAt(null);
  }

  return (
    <main className="login">
      <div className="login-card">
        <Logo className="login-logo" />
        <p className="login-brand">Weekly Hustle</p>

        {step === "form" ? (
          <>
            <h1 className="login-title">Welcome</h1>
            <p className="login-lead">Sign in or create an account with your email.</p>

            <form className="login-form" onSubmit={sendLink} noValidate>
              <label className="login-label" htmlFor="login-email">Email</label>
              <input
                id="login-email"
                className="login-input"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={error ? "true" : undefined}
                aria-describedby={error ? "login-error" : undefined}
                autoFocus
              />
              <button className="login-primary" type="submit" disabled={busy}>
                {busy ? "Sending…" : "Email me a sign-in link"}
              </button>
            </form>

            <div className="login-or" role="separator"><span>OR</span></div>

            <button className="login-google" type="button" onClick={google}>
              <GoogleMark />
              Continue with Google
            </button>
          </>
        ) : (
          <div className="login-sent">
            <h1 className="login-title">Check your email</h1>
            <p className="login-lead">
              We sent a sign-in link to <strong>{email.trim()}</strong>. Open it on this device to finish.
            </p>
            <button className="login-primary" type="button" onClick={sendLink} disabled={busy || wait > 0}>
              {wait > 0 ? `Resend in ${wait}s` : busy ? "Sending…" : "Resend email"}
            </button>
            <button className="login-link" type="button" onClick={useAnotherEmail}>
              Use a different email
            </button>
          </div>
        )}

        {error && <p id="login-error" className="login-error" role="alert">{error}</p>}
      </div>
    </main>
  );
}
