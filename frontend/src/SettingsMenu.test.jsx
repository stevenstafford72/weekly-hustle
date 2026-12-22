import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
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

  describe("when open", () => {
    // ThemeToggle reads the theme from <html> while rendering; tests run without a DOM.
    const open = (theme, props = {}) => {
      vi.stubGlobal("document", { documentElement: { dataset: { theme } } });
      return renderToStaticMarkup(
        <SettingsMenu defaultOpen email="steve.longname.stafford@example-mail.com" onManageHustles={() => {}} onSignOut={() => {}} {...props} />
      );
    };

    it("shows the full email, the dark-mode switch, Manage hustles and Sign out", () => {
      const html = open("dark");
      expect(html).toContain("steve.longname.stafford@example-mail.com");
      expect(html).toContain("Dark mode");
      expect(html).toContain("Manage hustles");
      expect(html).toContain("Sign out");
    });

    it("the switch is on in dark mode and off in light mode", () => {
      expect(open("dark")).toContain('role="menuitemcheckbox" aria-checked="true"');
      expect(open("light")).toContain('role="menuitemcheckbox" aria-checked="false"');
    });

    it("lists the switch before Manage hustles", () => {
      const html = open("dark");
      expect(html.indexOf("Dark mode")).toBeLessThan(html.indexOf("Manage hustles"));
    });
  });
});
