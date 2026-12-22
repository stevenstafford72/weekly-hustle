import { useState } from "react";
import { supabase } from "./supabase";

/*
  Placeholder sign-in form: works, but unstyled. Ticket #91 replaces it with the
  designed login page (logo, card, resend cooldown).
*/
export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  async function sendLink(e) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    setMessage(error ? error.message : "Check your email for a sign-in link.");
  }

  function google() {
    supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
  }

  return (
    <main className="auth-message">
      <h1>Weekly Hustle</h1>
      <form onSubmit={sendLink}>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" placeholder="you@example.com" />
        <button type="submit">Email me a sign-in link</button>
      </form>
      <button type="button" onClick={google}>Continue with Google</button>
      {message && <p role="status">{message}</p>}
    </main>
  );
}
