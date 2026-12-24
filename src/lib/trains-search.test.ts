import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { searchPlaces } from "./places";
import {
  daysLabel,
  isUnknownTrainNumber,
  knownTrainCount,
  runsOn,
  searchTrains,
  setTrainDbForTest,
  stationPlace,
  trainSegmentTiming,
  trainStopPlace,
  type TrainStop,
} from "./trains";

beforeAll(() => {
  setTrainDbForTest({ ...JSON.parse(readFileSync("public/data/trains-index.json", "utf8")), trains: "0123456789".split("").flatMap((d) => JSON.parse(readFileSync(`public/data/trains-${d}.json`, "utf8"))) });
});

describe("real train database", () => {
  it("contains thousands of real train numbers, official first", () => {
    expect(knownTrainCount()).toBeGreaterThan(7000);
    const hit = searchTrains("12621")[0];
    expect(hit?.n).toBe("12621");
    expect(hit?.src).toBe(0); // Trains at a Glance 2026
    expect(hit?.from[0]).toBe("MAS");
    expect(hit?.to[0]).toBe("NDLS");
    expect(hit?.dep).toBe("22:00");
    expect(hit?.arr).toBe("06:30");
    expect(hit?.dur).toBe(1950);
    expect(daysLabel(hit!)).toBe("Daily");
    expect(searchTrains("Lalbagh")[0]?.n).toMatch(/1260[78]/);
    expect(searchTrains("20607")[0]?.dep).toBe("05:50"); // not the old invented 13:05
  });

  it("resolves origin/destination to real station coordinates", () => {
    for (const n of ["12621", "12951", "20607", "52451"]) {
      const train = searchTrains(n)[0]!;
      expect(stationPlace(train.from[0], train.from[1]), n).toBeTruthy();
      expect(stationPlace(train.to[0], train.to[1]), n).toBeTruthy();
    }
  });

  it("knows running days", () => {
    const vb = searchTrains("20607")[0]!; // except Wednesday
    expect(runsOn(vb, "2026-12-23")).toBe(false); // Wednesday
    expect(runsOn(vb, "2026-12-24")).toBe(true); // Thursday
  });

  it("finds required station codes", () => {
    for (const code of ["AB", "KPD", "JTJ", "AJJ", "MYS", "TPTY", "RU", "CBE", "MAS", "SBC", "NDLS", "CSMT", "MAO"]) {
      expect(searchPlaces(code, "train")[0]?.code).toBe(code);
    }
  });

  it("flags unknown train numbers instead of failing silently", () => {
    expect(isUnknownTrainNumber("99999", "train")).toBe(true);
    expect(isUnknownTrainNumber("12621", "train")).toBe(false);
    expect(isUnknownTrainNumber("Lalbagh", "train")).toBe(false);
  });
});

describe("boarding to alighting segment", () => {
  const route: TrainStop[] = [
    { code: "MAS", name: "Chennai Central", arr: null, dep: "22:00", day: 1 },
    { code: "BZA", name: "Vijayawada Jn", arr: "03:40", dep: "03:50", day: 2 },
    { code: "NGP", name: "Nagpur", arr: "13:45", dep: "13:50", day: 2 },
    { code: "NDLS", name: "New Delhi", arr: "06:30", dep: null, day: 3 },
  ];

  it("times an intermediate segment from real stops, with boarding day offset", () => {
    expect(trainSegmentTiming(route, 1, 2)).toEqual({
      dep: "03:50",
      arr: "13:45",
      durationMin: 595,
      boardingDayOffset: 1,
    });
    expect(trainSegmentTiming(route, 0, 3)?.durationMin).toBe(1950);
    expect(trainSegmentTiming(route, 2, 1)).toBeNull();
  });

  it("infers missing day numbers across midnight", () => {
    const noDays = route.map((stop) => ({ ...stop, day: null }));
    expect(trainSegmentTiming(noDays, 1, 3)).toEqual({
      dep: "03:50",
      arr: "06:30",
      durationMin: 1600,
      boardingDayOffset: 1,
    });
  });

  it("resolves intermediate stops to real coordinates", () => {
    expect(trainStopPlace(route[1])?.code).toBe("BZA");
    expect(trainStopPlace({ code: null, name: "Dadar", arr: null, dep: "14:05", day: 1 })?.code).toMatch(/^(DR|DDR)$/);
    expect(trainStopPlace({ code: "ZZZZ", name: "Nowhere Halt", arr: null, dep: null, day: null })).toBeNull();
  });
});
