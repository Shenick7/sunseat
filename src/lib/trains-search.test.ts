import { describe, expect, it } from "vitest";
import { getPlace, searchPlaces } from "./places";
import { isUnknownTrainNumber, KNOWN_SERVICES, knownTrainCount, searchServices } from "./trains";

describe("expanded train directory", () => {
  it("includes at least 60 verified trains and finds 12621", () => {
    expect(knownTrainCount()).toBeGreaterThanOrEqual(60);
    const hit = searchServices("12621", "train")[0];
    expect(hit?.code).toBe("12621");
    expect(hit?.originId).toBe("station-mas");
    expect(hit?.destId).toBe("station-ndls");
    expect(hit?.name).toMatch(/Tamil Nadu/i);
    expect(searchServices("Lalbagh", "train")[0]?.code).toMatch(/1260[78]/);
    expect(searchServices("12621", "train")[0]?.name).toMatch(/Tamil Nadu/i);
  });

  it("resolves every curated train to real stations", () => {
    for (const service of KNOWN_SERVICES) {
      expect(getPlace(service.originId), service.code).toBeTruthy();
      expect(getPlace(service.destId), service.code).toBeTruthy();
      expect(service.departureTime).toMatch(/^\d{2}:\d{2}$/);
    }
  });

  it("finds required station codes", () => {
    for (const code of ["AB", "KPD", "JTJ", "AJJ", "MYS", "TPTY", "RU", "CBE", "MAS", "SBC", "NDLS", "CSMT", "MAO"]) {
      expect(searchPlaces(code, "train")[0]?.code).toBe(code);
    }
  });

  it("flags unknown 4-5 digit train numbers instead of failing silently", () => {
    expect(isUnknownTrainNumber("99999", "train")).toBe(true);
    expect(isUnknownTrainNumber("12621", "train")).toBe(false);
    expect(isUnknownTrainNumber("Lalbagh", "train")).toBe(false);
  });
});
