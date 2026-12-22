import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import WeekRange from "./WeekRange";

const text = (start, end) => renderToStaticMarkup(<WeekRange start={start} end={end} />).replace(/<!-- -->/g, "");
const plain = (html) => html.replace(/<[^>]+>/g, "");

describe("WeekRange", () => {
  it("shows one month and the year for a week inside a month", () => {
    expect(plain(text("2026-12-21", "2026-12-27"))).toBe("Dec 21 – 27, 2026");
  });

  it("repeats the month when the week crosses into a new one", () => {
    expect(plain(text("2026-10-26", "2026-11-01"))).toBe("Oct 26 – Nov 1, 2026");
  });

  it("shows both years when the week crosses New Year", () => {
    expect(plain(text("2026-12-28", "2027-01-03"))).toBe("Dec 28, 2026 – Jan 3, 2027");
  });

  it("wraps every year in .wr-year so iPad and phone can hide it", () => {
    const html = text("2026-12-28", "2027-01-03");
    expect(html.match(/class="wr-year"/g)).toHaveLength(2);
    expect(html.replace(/<span class="wr-year">[^<]*<\/span>/g, "")).toBe("Dec 28 – Jan 3");
  });
});
