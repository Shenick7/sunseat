import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { analyzeJourney } from "./journey";
import { getPlace, searchPlaces } from "./places";
import { TRAIN_LAYOUTS } from "./seats";
import { zonedTimeToUtc } from "./time";
import {
  resolvePlace,
  resolveTrainEndpoint,
  searchTrains,
  setTrainDbForTest,
  trainStationPlaces,
} from "./trains";

beforeAll(() => {
  setTrainDbForTest({
    ...JSON.parse(readFileSync("public/data/trains-index.json", "utf8")),
    trains: "0123456789".split("").flatMap((d) => JSON.parse(readFileSync(`public/data/trains-${d}.json`, "utf8"))),
  });
});

function ist(isoDate: string, clock: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  return zonedTimeToUtc(year, month, day, hour, minute, "Asia/Kolkata");
}

describe("audit 2026-12-25 search and restore", () => {
  it("does not treat short station codes as substrings of unrelated cities", () => {
    const hits = searchPlaces("WL", "train", 8, trainStationPlaces());
    expect(hits[0]?.code).toBe("WL");
    expect(hits.some((place) => place.id === "city-aizawl")).toBe(false);
  });

  it("finds train-database stations that are missing from the short bundled list", () => {
    expect(searchPlaces("KMT", "train")[0]?.code).not.toBe("KMT");
    expect(searchPlaces("KMT", "train", 8, trainStationPlaces())[0]?.code).toBe("KMT");
    expect(searchPlaces("Khammam", "train", 8, trainStationPlaces()).some((place) => place.code === "KMT" || place.city === "Khammam")).toBe(
      true,
    );
  });

  it("matches common misspellings and compact train names", () => {
    expect(searchPlaces("banglore", "train")[0]?.city.toLowerCase()).toMatch(/bengaluru|bangalore/);
    expect(searchPlaces("chenai", "train")[0]?.city.toLowerCase()).toBe("chennai");
    expect(searchTrains("tamilnadu")[0]?.n).toMatch(/1262[12]/);
    expect(searchTrains("chennai delhi").some((train) => train.n === "12621" || train.n === "12622")).toBe(true);
  });

  it("restores train-database station ids used by share links and recents", () => {
    expect(getPlace("station-kmt")).toBeUndefined();
    expect(resolvePlace("station-kmt")?.code).toBe("KMT");
  });

  it("resolves timetable endpoints whose code is missing or stored as the name", () => {
    expect(resolveTrainEndpoint(null, "RKMP")?.code).toBe("RKMP");
    expect(resolveTrainEndpoint(null, "Bengaluru")?.city.toLowerCase()).toMatch(/bengaluru|bangalore/);
    expect(resolveTrainEndpoint(null, "Bengaluru")?.id).toBe("city-bengaluru");
    expect(resolveTrainEndpoint(null, "Yog Nagri Rishikesh")?.code).toBe("RKSH");
    expect(resolveTrainEndpoint("LFG", "Lower Haflong")).toBeNull();
    const trains = "0123456789".split("").flatMap((d) => JSON.parse(readFileSync(`public/data/trains-${d}.json`, "utf8")));
    const unresolved = trains.filter(
      (train: { from: [string | null, string]; to: [string | null, string] }) =>
        !resolveTrainEndpoint(train.from[0], train.from[1]) || !resolveTrainEndpoint(train.to[0], train.to[1]),
    );
    expect(unresolved.length).toBeLessThan(220);
    expect(unresolved.length).toBeLessThan(415);
  });
});

describe("audit 2026-12-25 solar labels and 3E", () => {
  it("does not label a mid-route sunset as the origin city", () => {
    const result = analyzeJourney({
      mode: "train",
      origin: getPlace("station-mas")!,
      destination: getPlace("station-ndls")!,
      departureUtc: ist("2026-12-24", "22:00"),
      durationMin: 1950,
      priority: "shade",
    });
    const sunset = result.events.find((event) => event.kind === "sunset");
    expect(sunset).toBeTruthy();
    expect(sunset?.placeLabel.toLowerCase()).not.toBe("chennai");
    expect(result.events.some((event) => event.kind === "sunrise")).toBe(true);
  });

  it("keeps reverse overnight sides opposite the outbound call", () => {
    const outbound = analyzeJourney({
      mode: "train",
      origin: getPlace("station-mas")!,
      destination: getPlace("station-ndls")!,
      departureUtc: ist("2026-12-24", "22:00"),
      durationMin: 1950,
      priority: "shade",
    });
    const inbound = analyzeJourney({
      mode: "train",
      origin: getPlace("station-ndls")!,
      destination: getPlace("station-mas")!,
      departureUtc: ist("2026-12-24", "21:05"),
      durationMin: 2010,
      priority: "shade",
    });
    expect(outbound.verdict.side).not.toBe(inbound.verdict.side);
    expect(inbound.events.filter((event) => event.kind === "sunrise").length).toBeGreaterThanOrEqual(2);
  });

  it("keeps 3E distinct from 3A", () => {
    expect(TRAIN_LAYOUTS.find((layout) => layout.id === "3e")?.seats).toHaveLength(81);
  });
});
