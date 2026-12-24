import { describe, expect, it } from "vitest";
import { analyzeJourney, classifySun, relativeAzimuth, sampleAt } from "./journey";
import { getPlace } from "./places";
import { solarPosition } from "./solar";
import { formatClock, isoDateInZone, zonedTimeToUtc } from "./time";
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

function at(result: ReturnType<typeof analyzeJourney>, minutes: number) {
  return sampleAt(
    result.path,
    result.departureUtc,
    result.durationMin,
    minutes,
    result.origin.city,
    result.origin,
    result.destination,
  );
}

describe("Indian corridor left/right sanity", () => {
  it("puts morning sun on the left and afternoon sun on the right for Mumbai to Goa", () => {
    const morning = at(run("station-csmt", "station-mao", "train", "2026-12-24", "08:00", 240), 60);
    const afternoon = at(run("station-csmt", "station-mao", "train", "2026-12-24", "14:30", 180), 45);
    expect(morning.heading).toBeGreaterThan(140);
    expect(morning.heading).toBeLessThan(200);
    expect(morning.azimuth).toBeGreaterThan(95);
    expect(morning.azimuth).toBeLessThan(140);
    expect(morning.sunSide).toBe("left");
    expect(afternoon.azimuth).toBeGreaterThan(210);
    expect(afternoon.sunSide).toBe("right");
  });

  it("puts morning sun on the left and afternoon sun on the right for Delhi to Mumbai", () => {
    const morning = at(run("station-ndls", "station-csmt", "train", "2026-12-24", "08:00", 360), 90);
    const afternoon = at(run("station-ndls", "station-csmt", "train", "2026-12-24", "14:30", 300), 90);
    expect(morning.heading).toBeGreaterThan(180);
    expect(morning.heading).toBeLessThan(230);
    expect(morning.sunSide).toBe("left");
    expect(afternoon.sunSide).toBe("right");
  });

  it("puts midday winter sun on the right for Bengaluru to Chennai, with morning ahead and late sun behind", () => {
    const midday = at(run("station-sbc", "station-mas", "train", "2026-12-24", "11:30", 240), 45);
    const morning = at(run("station-sbc", "station-mas", "train", "2026-12-24", "07:00", 240), 20);
    const late = at(run("station-sbc", "station-mas", "train", "2026-12-24", "17:00", 90), 20);
    expect(midday.azimuth).toBeGreaterThan(160);
    expect(midday.azimuth).toBeLessThan(220);
    expect(midday.sunSide).toBe("right");
    expect(["ahead", "right"]).toContain(morning.sunSide);
    expect(morning.relativeAzimuth).toBeGreaterThan(0);
    expect(morning.relativeAzimuth).toBeLessThan(40);
    expect(["behind", "right"]).toContain(late.sunSide);
    expect(late.relativeAzimuth).toBeGreaterThan(90);
  });

  it("puts midday winter sun on the left for Chennai to Bengaluru", () => {
    const midday = at(run("station-mas", "station-sbc", "train", "2026-12-24", "11:30", 240), 90);
    expect(midday.heading).toBeGreaterThan(230);
    expect(midday.heading).toBeLessThan(300);
    expect(midday.sunSide).toBe("left");
    expect(midday.klass).toBe("left-sun");
  });
});

describe("overnight journeys and IST", () => {
  it("rolls the calendar date after midnight and keeps night hours dark", () => {
    const result = run("station-csmt", "station-mao", "train", "2026-12-24", "22:00", 600);
    const night = at(result, 90);
    const morning = at(result, 570);
    expect(night.klass).toBe("night");
    expect(night.elevation).toBeLessThan(-6);
    expect(isoDateInZone(night.utc, "Asia/Kolkata")).toBe("2026-12-24");
    expect(isoDateInZone(morning.utc, "Asia/Kolkata")).toBe("2026-12-25");
    expect(formatClock(morning.utc, "Asia/Kolkata")).toMatch(/AM/);
    expect(morning.elevation).toBeGreaterThan(-0.833);
    const sunrise = result.events.find((event) => event.kind === "sunrise");
    expect(sunrise).toBeTruthy();
    expect(sunrise?.side).toBe("left");
  });

  it("computes 08:00 India Standard Time as 02:30 UTC regardless of host timezone", () => {
    const departure = zonedTimeToUtc(2026, 12, 24, 8, 0, "Asia/Kolkata");
    expect(departure.toISOString()).toBe("2026-12-24T02:30:00.000Z");
    const sun = solarPosition(departure, 19.076, 72.8777);
    expect(sun.azimuth).toBeGreaterThan(100);
    expect(sun.azimuth).toBeLessThan(140);
    expect(sun.elevation).toBeGreaterThan(5);
  });

  it("treats a fully overnight hop as night on both windows", () => {
    const result = run("city-chennai", "city-bengaluru", "train", "2026-12-24", "23:00", 180);
    expect(result.verdict.headline).toMatch(/night journey/i);
    expect(result.samples.every((sample) => sample.klass === "night" || sample.klass === "twilight")).toBe(true);
  });
});

describe("duration and relative geometry guards", () => {
  it("clamps journey duration into the supported 15–1800 minute window", () => {
    const short = run("station-mas", "station-sbc", "train", "2026-12-24", "08:00", 5);
    const long = run("station-mas", "station-sbc", "train", "2026-12-24", "08:00", 5000);
    expect(short.durationMin).toBe(15);
    expect(long.durationMin).toBe(1800);
  });

  it("classifies a sun nearly opposite the heading as behind", () => {
    const relative = relativeAzimuth(280, 104);
    expect(Math.abs(relative)).toBeGreaterThan(158);
    expect(classifySun(8, relative).klass).toBe("behind");
  });
});
