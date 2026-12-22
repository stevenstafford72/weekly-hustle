import { describe, expect, it } from "vitest";
import { shortRange } from "./timeLabel";

describe("shortRange", () => {
  it("drops :00 and puts AM/PM only on the end for a shift under 12 hours", () => {
    expect(shortRange("08:00:00", 480)).toBe("8 – 4 PM");
    expect(shortRange("16:00:00", 300)).toBe("4 – 9 PM");
  });

  it("keeps minutes that are not :00", () => {
    expect(shortRange("17:30:00", 60)).toBe("5:30 – 6:30 PM");
    expect(shortRange("10:30", 120)).toBe("10:30 – 12:30 PM");
  });

  it("keeps AM and PM on both times for a shift of 12 hours or more", () => {
    expect(shortRange("08:00:00", 840)).toBe("8 AM – 10 PM");
    expect(shortRange("08:00:00", 720)).toBe("8 AM – 8 PM");
  });

  it("wraps past midnight", () => {
    expect(shortRange("23:00:00", 240)).toBe("11 – 3 AM");
    expect(shortRange("00:00:00", 60)).toBe("12 – 1 AM");
  });

  it("says so when there is no start time", () => {
    expect(shortRange(null, 60)).toBe("No time set");
  });
});
