import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The real client needs project keys, and the login page imports it.
vi.mock("./supabase", () => ({ supabase: null, signOut: vi.fn() }));

import { GateView } from "./AuthGate";

// ThemeToggle reads the theme from <html> while rendering; tests run without a DOM.
vi.stubGlobal("document", { documentElement: { dataset: { theme: "dark" } } });

const session = { user: { email: "steve@example.com" } };
const app = (s) => <p>app for {s.user.email}</p>;

describe("GateView", () => {
  it("shows an empty busy screen while Supabase answers, never the app or login", () => {
    const html = renderToStaticMarkup(<GateView status="loading" session={null}>{app}</GateView>);
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("app for");
    expect(html).not.toContain("sign-in link");
  });

  it("shows the login page when signed out", () => {
    const html = renderToStaticMarkup(<GateView status="out" session={null}>{app}</GateView>);
    expect(html).toContain("Email me a sign-in link");
    expect(html).toContain("Continue with Google");
    expect(html).not.toContain("app for");
  });

  it("shows the app, with the session, when signed in", () => {
    const html = renderToStaticMarkup(<GateView status="in" session={session}>{app}</GateView>);
    expect(html).toContain("app for steve@example.com");
  });

  it("says sign-in isn't set up when the keys are missing", () => {
    const html = renderToStaticMarkup(<GateView status="unconfigured" session={null}>{app}</GateView>);
    expect(html).toContain("isn&#x27;t set up");
    expect(html).toContain("VITE_SUPABASE_URL");
    expect(html).not.toContain("app for");
  });
});
