import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import SettingsMenu from "./SettingsMenu";

describe("SettingsMenu", () => {
  it("starts closed: a gear button named Settings and no menu", () => {
    const html = renderToStaticMarkup(<SettingsMenu onManageHustles={() => {}} />);
    expect(html).toContain('aria-label="Settings"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Manage hustles");
    expect(html).not.toContain('role="menu"');
  });

  it("never shows the account details or Sign out while closed", () => {
    const html = renderToStaticMarkup(<SettingsMenu email="steve@example.com" onSignOut={() => {}} />);
    expect(html).not.toContain("steve@example.com");
    expect(html).not.toContain("Sign out");
  });
});
