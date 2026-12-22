import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The real client needs project keys.
vi.mock("./supabase", () => ({ supabase: null, signOut: vi.fn() }));

import LoginPage from "./LoginPage";

// ThemeToggle reads the theme from <html> while rendering; tests run without a DOM.
vi.stubGlobal("document", { documentElement: { dataset: { theme: "dark" } } });

describe("LoginPage", () => {
  const html = renderToStaticMarkup(<LoginPage />);

  it("greets with the logo and one line of explanation", () => {
    expect(html).toContain("Welcome");
    expect(html).toContain('alt="Weekly Hustle"');
    expect(html).toContain("Sign in or create an account with your email.");
  });

  it("offers an email link and Google, and nothing else", () => {
    expect(html).toContain('type="email"');
    expect(html).toContain("Email me a sign-in link");
    expect(html).toContain("Continue with Google");
    expect(html).not.toContain('type="password"');
    expect(html).not.toMatch(/Facebook|Apple|Forgot/);
  });

  it("has the theme toggle in the corner", () => {
    expect(html).toContain("login-theme");
  });

  it("starts without an error message", () => {
    expect(html).not.toContain('role="alert"');
  });
});
