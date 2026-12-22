import { useEffect, useState } from "react";
import LoginPage from "./LoginPage";
import { supabase } from "./supabase";
import "./AuthGate.css";

/*
  Shows the app only to a signed-in user. Before the first answer from
  Supabase it shows an empty themed screen (no flash of the login page).

  `children` is a function that receives the session, e.g.
  <AuthGate>{(session) => <App email={session.user.email} />}</AuthGate>
*/
export function GateView({ status, session, children }) {
  if (status === "loading") return <div className="auth-loading" aria-busy="true" />;
  if (status === "unconfigured") {
    return (
      <main className="auth-message">
        <h1>Sign-in isn't set up</h1>
        <p>
          Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to
          frontend/.env.local and restart the dev server.
        </p>
      </main>
    );
  }
  if (status === "out") return <LoginPage />;
  return children(session);
}

export default function AuthGate({ children }) {
  const [state, setState] = useState(
    supabase ? { status: "loading", session: null } : { status: "unconfigured", session: null }
  );

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ status: session ? "in" : "out", session });
    });
    // onAuthStateChange fires INITIAL_SESSION first, so no separate getSession
    return () => data.subscription.unsubscribe();
  }, []);

  return <GateView {...state}>{children}</GateView>;
}
