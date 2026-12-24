import { describe, expect, it } from "vitest";
import { analyzeJourney, estimateDurationMin } from "./journey";
import { getPlace, INDIAN_CITY_COUNT, searchPlaces } from "./places";
import { zonedTimeToUtc } from "./time";
import type { Place, TravelMode } from "./types";

function place(id: string): Place {
  const found = getPlace(id);
  if (!found) throw new Error(`Missing place ${id}`);
  return found;
}

function depart(isoDate: string, clock: string, tz = "Asia/Kolkata"): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  return zonedTimeToUtc(year, month, day, hour, minute, tz);
}

function run(
  originId: string,
  destId: string,
  mode: TravelMode,
  isoDate: string,
  clock: string,
  durationMin: number,
) {
  return analyzeJourney({
    mode,
    origin: place(originId),
    destination: place(destId),
    departureUtc: depart(isoDate, clock),
    durationMin,
    priority: "shade",
  });
}

describe("place dataset", () => {
  it("bundles at least 250 Indian cities plus station and airport codes", () => {
    expect(INDIAN_CITY_COUNT).toBeGreaterThanOrEqual(250);
    expect(searchPlaces("MAS", "train")[0]?.code).toBe("MAS");
    expect(searchPlaces("MAA", "flight")[0]?.code).toBe("MAA");
    expect(searchPlaces("DXB", "flight")[0]?.code).toBe("DXB");
    expect(searchPlaces("NDLS", "train")[0]?.code).toBe("NDLS");
    expect(searchPlaces("CSMT", "train")[0]?.code).toBe("CSMT");
  });
});

describe("journey shade sides", () => {
  it("gives a northbound morning trip sun on the right and shade on the left", () => {
    const result = run("city-bengaluru", "city-hyderabad", "train", "2026-06-21", "08:00", 180);
    const mid = result.samples[Math.floor(result.samples.length / 3)];
    expect(mid.heading).toBeGreaterThan(330 - 360);
    expect(mid.azimuth).toBeLessThan(180);
    expect(result.leftShadePct).toBeGreaterThan(result.rightShadePct + 20);
    expect(result.verdict.side).toBe("left");
  });

  it("gives a northbound late-afternoon trip sun on the left and shade on the right", () => {
    const result = run("city-bengaluru", "city-hyderabad", "bus", "2026-06-21", "15:30", 180);
    const mid = result.samples[Math.floor(result.samples.length / 2)];
    expect(mid.azimuth).toBeGreaterThan(180);
    expect(result.rightShadePct).toBeGreaterThan(result.leftShadePct + 20);
    expect(result.verdict.side).toBe("right");
  });

  it("marks an overnight trip as fully shaded on both sides", () => {
    const result = run("city-chennai", "city-bengaluru", "train", "2026-12-24", "22:30", 300);
    expect(result.leftShadePct).toBeGreaterThan(99);
    expect(result.rightShadePct).toBeGreaterThan(99);
    expect(result.leftHarshMin).toBe(0);
    expect(result.rightHarshMin).toBe(0);
    expect(result.samples.every((sample) => sample.klass === "night" || sample.klass === "twilight")).toBe(true);
  });

  it("puts sunrise on the right for a northbound dawn trip", () => {
    const result = analyzeJourney({
      mode: "train",
      origin: place("city-chennai"),
      destination: place("city-nellore"),
      departureUtc: depart("2026-12-24", "05:50"),
      durationMin: 150,
      priority: "views",
    });
    const sunrise = result.events.find((event) => event.kind === "sunrise");
    expect(sunrise).toBeTruthy();
    expect(sunrise?.side).toBe("right");
    expect(result.verdict.headline).toMatch(/RIGHT|Window F|Sunrise/i);
  });

  it("puts sunset on the left for a northbound dusk trip", () => {
    const result = analyzeJourney({
      mode: "bus",
      origin: place("city-chennai"),
      destination: place("city-nellore"),
      departureUtc: depart("2026-12-24", "16:20"),
      durationMin: 150,
      priority: "views",
    });
    const sunset = result.events.find((event) => event.kind === "sunset");
    expect(sunset).toBeTruthy();
    expect(sunset?.side).toBe("left");
  });

  it("checks an eastbound sunrise and a westbound sunset", () => {
    const eastbound = analyzeJourney({
      mode: "train",
      origin: place("city-mumbai"),
      destination: place("city-nagpur"),
      departureUtc: depart("2026-03-20", "06:10"),
      durationMin: 180,
      priority: "views",
    });
    const sunrise = eastbound.events.find((event) => event.kind === "sunrise");
    expect(sunrise).toBeTruthy();
    expect(["left", "right", "ahead", "behind"]).toContain(sunrise?.side);
    const afterRise = eastbound.samples.find((sample) => sample.elevation > 4);
    expect(afterRise).toBeTruthy();
    expect(afterRise!.azimuth).toBeLessThan(180);

    const westbound = analyzeJourney({
      mode: "flight",
      origin: place("airport-bom"),
      destination: place("airport-del"),
      departureUtc: depart("2026-03-20", "17:40"),
      durationMin: 130,
      priority: "views",
    });
    const sunset = westbound.events.find((event) => event.kind === "sunset");
    expect(sunset).toBeTruthy();
    const beforeSet = [...westbound.samples].reverse().find((sample) => sample.elevation > 2);
    expect(beforeSet).toBeTruthy();
    expect(beforeSet!.azimuth).toBeGreaterThan(180);
  });

  it("estimates a longer block time for a train than for the same flight", () => {
    const train = estimateDurationMin(1140, "train");
    const flight = estimateDurationMin(1140, "flight");
    expect(train).toBeGreaterThan(flight);
    expect(flight).toBeGreaterThan(90);
  });
});
