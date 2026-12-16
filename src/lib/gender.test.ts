import { describe, expect, it } from "vitest";
import { getAllowedSegments, resolvePreferredSegment } from "./gender";

describe("Salon Business Type & Gender Visibility rules", () => {
  it("UNISEX mode handles all four MEN/WOMEN ON/OFF states cleanly", () => {
    // Case 1: Men ON + Women ON
    expect(
      getAllowedSegments("UNISEX", [
        { segment: "MEN", isEnabled: true },
        { segment: "WOMEN", isEnabled: true },
      ]),
    ).toEqual(["MEN", "WOMEN"]);

    // Case 2: Men ON + Women OFF
    expect(
      getAllowedSegments("UNISEX", [
        { segment: "MEN", isEnabled: true },
        { segment: "WOMEN", isEnabled: false },
      ]),
    ).toEqual(["MEN"]);

    // Case 3: Men OFF + Women ON
    expect(
      getAllowedSegments("UNISEX", [
        { segment: "MEN", isEnabled: false },
        { segment: "WOMEN", isEnabled: true },
      ]),
    ).toEqual(["WOMEN"]);

    // Case 4: Men OFF + Women OFF
    expect(
      getAllowedSegments("UNISEX", [
        { segment: "MEN", isEnabled: false },
        { segment: "WOMEN", isEnabled: false },
      ]),
    ).toEqual([]);
  });

  it("MEN_ONLY strictly hides WOMEN even if WOMEN experience record is enabled", () => {
    expect(
      getAllowedSegments("MEN_ONLY", [
        { segment: "MEN", isEnabled: true },
        { segment: "WOMEN", isEnabled: true },
      ]),
    ).toEqual(["MEN"]);
  });

  it("WOMEN_ONLY strictly hides MEN even if MEN experience record is enabled", () => {
    expect(
      getAllowedSegments("WOMEN_ONLY", [
        { segment: "MEN", isEnabled: true },
        { segment: "WOMEN", isEnabled: true },
      ]),
    ).toEqual(["WOMEN"]);
  });

  it("resolves preferred segment safely and falls back when requested segment is disabled", () => {
    expect(
      resolvePreferredSegment({
        requested: "men",
        cookieValue: "WOMEN",
        allowedSegments: ["MEN", "WOMEN"],
      }),
    ).toBe("MEN");

    expect(
      resolvePreferredSegment({
        requested: "women",
        cookieValue: "WOMEN",
        allowedSegments: ["MEN"],
      }),
    ).toBe("MEN");

    expect(
      resolvePreferredSegment({
        requested: "men",
        cookieValue: "WOMEN",
        allowedSegments: [],
      }),
    ).toBeNull();
  });
});
