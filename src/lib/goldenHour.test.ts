import { describe, expect, it } from "vitest";
import { analyzeJourney } from "./journey";
import { getPlace } from "./places";
import { solarPosition } from "./solar";
import { zonedTimeToUtc } from "./time";
import {
  buildGoldenHourTimeline,
  goldenHourCalendar,
  goldenHourSummaryText,
  reminderMoments,
} from "./goldenHour";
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
    priority: "views",
  });
}

describe("golden-hour timeline", () => {
  it("lists the same sunrise and sunset instants the journey analyser found", () => {
    const result = run("station-csmt", "station-mao", "train", "2026-12-24", "22:00", 600);
    const timeline = buildGoldenHourTimeline(result, new Date("2026-12-24T16:30:00.000Z"));
    expect(result.events.length).toBeGreaterThan(0);
    expect(timeline.sunEvents).toHaveLength(result.events.length);
    for (const event of result.events) {
      const match = timeline.sunEvents.find((item) => item.kind === event.kind && Math.abs(item.startMin - event.minutes) < 0.01);
      expect(match).toBeTruthy();
      expect(match?.startUtc.getTime()).toBe(event.utc.getTime());
      expect(match?.placeLabel).toBe(event.placeLabel);
      expect(match?.side).toBe(event.side);
      const sun = solarPosition(event.utc, event.lat, event.lon);
      expect(Math.abs(sun.elevation - (result.cruiseAltitudeM > 0 ? sun.elevation : -0.833))).toBeLessThan(0.05);
    }
  });

  it("puts an afternoon Chennai–Bengaluru sunset on the computed window side", () => {
    const result = run("station-mas", "station-sbc", "train", "2027-01-02", "13:30", 390);
    const sunset = result.events.find((event) => event.kind === "sunset");
    expect(sunset).toBeTruthy();
    const timeline = buildGoldenHourTimeline(result);
    const item = timeline.sunEvents.find((entry) => entry.kind === "sunset");
    expect(item?.startLabel).toBe(sunset?.timeLabel);
    expect(item?.placeLabel).toBe(sunset?.placeLabel);
    expect(["left", "right", "ahead", "behind", "none"]).toContain(item?.side);
    expect(item?.originTz).toBe("Asia/Kolkata");
    expect(item?.startLabel).toMatch(/\d{1,2}:\d{2} (AM|PM)/);
  });

  it("reports no sunrise or sunset on a short midday hop", () => {
    const result = run("city-mumbai", "city-pune", "bus", "2026-12-24", "11:00", 90);
    const timeline = buildGoldenHourTimeline(result);
    expect(result.events).toHaveLength(0);
    expect(timeline.sunEvents).toHaveLength(0);
  });

  it("includes stored scenic stretches on the Mumbai–Goa corridor", () => {
    const result = run("station-csmt", "station-mao", "train", "2026-12-24", "08:00", 600);
    const timeline = buildGoldenHourTimeline(result);
    expect(timeline.scenic.length).toBeGreaterThan(0);
    expect(timeline.scenic.some((item) => /Arabian Sea|Western Ghats/i.test(item.scenicName ?? ""))).toBe(true);
    expect(timeline.scenic.every((item) => item.remindable === false)).toBe(true);
  });

  it("does not invent scenic stretches for a corridor with no stored data", () => {
    const result = run("city-delhi", "city-jaipur", "train", "2026-12-24", "08:00", 270);
    const timeline = buildGoldenHourTimeline(result);
    expect(timeline.scenic).toHaveLength(0);
  });

  it("builds a share summary from the computed times, not placeholder text", () => {
    const result = run("station-mas", "station-sbc", "train", "2027-01-02", "13:30", 390);
    const timeline = buildGoldenHourTimeline(result, new Date("2027-01-02T08:00:00.000Z"));
    const text = goldenHourSummaryText(result, timeline, "https://getsunseat.pages.dev/golden-hour");
    expect(text).toContain("SunSeat Golden-hour moments");
    expect(text).toContain(result.verdict.headline);
    expect(text).toContain("2027-01-02T08:00:00.000Z");
    expect(text).toContain("NOAA solar-position");
    if (timeline.sunEvents[0]) {
      expect(text).toContain(timeline.sunEvents[0].startLabel);
      expect(text).toContain(timeline.sunEvents[0].placeLabel);
    }
  });

  it("writes calendar alarms from the same UTC instants as the timeline", () => {
    const result = run("station-mas", "station-sbc", "train", "2027-01-02", "13:30", 390);
    const timeline = buildGoldenHourTimeline(result);
    const moments = reminderMoments(result, timeline);
    expect(moments.length).toBeGreaterThan(0);
    const ics = goldenHourCalendar(result, timeline, new Date("2027-01-02T08:00:00.000Z"));
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("TRIGGER:-PT10M");
    for (const moment of moments) {
      const stamp = moment.startUtc.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
      expect(ics).toContain(`DTSTART:${stamp}`);
    }
  });
});
