import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The real client needs project keys.
vi.mock("./supabase", () => ({ supabase: null, signOut: vi.fn() }));

import LoginPage from "./LoginPage";

describe("LoginPage", () => {
  const html = renderToStaticMarkup(<LoginPage />);

  it("shows the logo with the app name, then a greeting and one line of explanation", () => {
    expect(html).toContain("logo-img--on-light");
    expect(html).toContain('<p class="login-brand">Weekly Hustle</p>');
    expect(html).toContain("Welcome");
    expect(html).toContain("Sign in or create an account with your email.");
  });

  it("offers an email link and Google, and nothing else", () => {
    expect(html).toContain('type="email"');
    expect(html).toContain("Email me a sign-in link");
    expect(html).toContain("Continue with Google");
    expect(html).not.toContain('type="password"');
    expect(html).not.toMatch(/Facebook|Apple|Forgot/);
  });

  it("has no theme picker: the page follows the browser's light or dark setting", () => {
    expect(html).not.toContain("login-theme");
    expect(html).not.toMatch(/Switch to|theme/i);
  });

  it("starts without an error message", () => {
    expect(html).not.toContain('role="alert"');
  });
});
