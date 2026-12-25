import { describe, expect, it } from "vitest";
import { analyzeJourney, estimateDurationMin } from "./journey";
import { applyDelayToDateTime, compareDepartureTimes, departureUtcFromLocal } from "./planner";
import { scenicOpportunities } from "./scenic";
import { parseShareParams } from "./shareUrl";
import { isRealIsoDate, zonedTimeToUtc, zonedParts } from "./time";
import { midpoint } from "./weather";
import { PLACES } from "./places";

const place = (id: string) => PLACES.find((p) => p.id === id)!;

describe("audit fixes 2026-12-24", () => {
  it("delay across midnight advances the date", () => {
    expect(applyDelayToDateTime("2026-12-24", "23:30", 60)).toEqual({ date: "2026-12-25", time: "00:30" });
    expect(applyDelayToDateTime("2026-12-24", "08:00", 90.5).time).toBe("09:31");
  });

  it("rejects impossible dates and times", () => {
    expect(isRealIsoDate("2026-02-31")).toBe(false);
    expect(isRealIsoDate("2026-02-28")).toBe(true);
    expect(departureUtcFromLocal("2026-02-31", "08:00", "Asia/Kolkata")).toBeNull();
    expect(departureUtcFromLocal("2026-12-24", "25:99", "Asia/Kolkata")).toBeNull();
    const shared = parseShareParams("?date=2026-02-31&time=99:99&dur=2955");
    expect(shared?.date).toBeUndefined();
    expect(shared?.time).toBeUndefined();
    expect(shared?.durationMin).toBe(2955); // >30h journeys no longer truncated
  });

  it("DST gap shifts forward, never backwards", () => {
    const utc = zonedTimeToUtc(2026, 3, 8, 2, 30, "America/New_York");
    const parts = zonedParts(utc, "America/New_York");
    expect(parts.hour).toBeGreaterThanOrEqual(3);
  });

  it("weather midpoint crosses the antimeridian correctly", () => {
    const mid = midpoint({ lat: 35.7, lon: 139.7 }, { lat: 37.6, lon: -122.4 });
    expect(Math.abs(mid.lon)).toBeGreaterThan(150);
  });

  it("estimated duration is monotonic in distance", () => {
    for (const mode of ["train", "bus"] as const) {
      let prev = 0;
      for (let km = 20; km <= 2000; km += 20) {
        const mins = estimateDurationMin(km, mode);
        expect(mins).toBeGreaterThanOrEqual(prev - 15); // 15-min rounding slack
        prev = mins;
      }
    }
  });

  it("DST gap shifts by the gap size in eastern/southern zones too", () => {
    // Sydney 02:30 on spring-forward day does not exist; 03:30 is correct,
    // the old abs-diff shift landed at 04:30.
    expect(zonedParts(zonedTimeToUtc(2026, 10, 4, 2, 30, "Australia/Sydney"), "Australia/Sydney").hour).toBe(3);
    expect(zonedParts(zonedTimeToUtc(2026, 3, 29, 1, 30, "Europe/London"), "Europe/London").hour).toBe(2);
    const lordHowe = zonedParts(zonedTimeToUtc(2026, 10, 4, 2, 15, "Australia/Lord_Howe"), "Australia/Lord_Howe");
    expect([lordHowe.hour, lordHowe.minute]).toEqual([2, 45]); // 30-minute zone
  });

  it("no scenic views are recommended in full darkness", () => {
    const result = analyzeJourney({
      mode: "train",
      origin: place("city-mumbai"),
      destination: place("station-mao"),
      departureUtc: departureUtcFromLocal("2026-12-26", "23:00", "Asia/Kolkata")!,
      durationMin: 240,
      priority: "views",
    });
    expect(result.daylightMin).toBeLessThan(1);
    expect(scenicOpportunities(result)).toEqual([]);
  });

  it("planner never recommends a fully-night departure over daylight", () => {
    for (const priority of ["shade", "views"] as const) {
      const slots = compareDepartureTimes({
        mode: "train",
        origin: place("city-chennai"),
        destination: place("city-bengaluru"),
        date: "2026-12-26",
        durationMin: 360,
        priority,
      });
      const recommended = slots.find((slot) => slot.recommended)!;
      expect(recommended.result.daylightMin).toBeGreaterThanOrEqual(1);
    }
  });

  it("shade percentage counts daylight only, not night", () => {
    const result = analyzeJourney({
      mode: "train",
      origin: place("city-chennai"),
      destination: place("city-bengaluru"),
      departureUtc: departureUtcFromLocal("2026-12-24", "20:00", "Asia/Kolkata")!,
      durationMin: 720,
      priority: "shade",
    });
    // Mostly night: the side facing the short daylight sun must not hide
    // behind night dilution — gap between sides stays meaningful.
    expect(Math.abs(result.leftShadePct - result.rightShadePct)).toBeGreaterThan(20);
  });
});
