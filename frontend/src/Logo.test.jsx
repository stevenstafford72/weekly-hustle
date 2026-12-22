import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Logo from "./Logo";

describe("Logo", () => {
  it("renders the light and dark icons; CSS shows the one for the theme", () => {
    const html = renderToStaticMarkup(<Logo />);
    expect(html).toContain("logo-img--on-light");
    expect(html).toContain("logo-img--on-dark");
    expect(html.match(/<img/g)).toHaveLength(2);
  });

  it("is decorative by default and named when asked", () => {
    expect(renderToStaticMarkup(<Logo />)).toContain('alt=""');
    expect(renderToStaticMarkup(<Logo alt="Weekly Hustle" />)).toContain('alt="Weekly Hustle"');
  });
});
