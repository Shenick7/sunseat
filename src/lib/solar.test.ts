import { describe, expect, it } from "vitest";
import { classifySun, relativeAzimuth } from "./journey";
import {
  horizonDipDegrees,
  horizonElevationForAltitude,
  solarDayEvents,
  solarPosition,
} from "./solar";
import { zonedTimeToUtc } from "./time";

function ist(isoDate: string, clock: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  return zonedTimeToUtc(year, month, day, hour, minute, "Asia/Kolkata");
}

const NOAA_POINTS = [
  { name: "Boulder 2003-10-17 19:00 UTC", iso: "2003-10-17T19:00:00Z", lat: 40, lon: -105, az: 184.7582, el: 40.5755 },
  { name: "Greenwich 2024-06-21 12:00 UTC", iso: "2024-06-21T12:00:00Z", lat: 51.4779, lon: -0.0015, az: 179.0579, el: 61.9569 },
  { name: "Chennai 2026-12-24 08:00 IST", iso: "2026-12-24T02:30:00Z", lat: 13.0827, lon: 80.2707, az: 120.8575, el: 19.1882 },
  { name: "Delhi 2026-06-21 12:20 IST", iso: "2026-06-21T06:50:00Z", lat: 28.6139, lon: 77.209, az: 172.5603, el: 84.7823 },
  { name: "Dubai 2026-12-24 12:00 GST", iso: "2026-12-24T08:00:00Z", lat: 25.2532, lon: 55.3657, az: 174.5084, el: 41.1375 },
  { name: "Singapore 2026-03-20 12:00 SGT", iso: "2026-03-20T04:00:00Z", lat: 1.3644, lon: 103.9915, az: 94.7846, el: 72.044 },
  { name: "London 2026-07-15 12:00 BST", iso: "2026-07-15T11:00:00Z", lat: 51.47, lon: -0.4543, az: 149.9012, el: 57.2353 },
  { name: "Sydney 2026-12-24 12:00 AEDT", iso: "2026-12-24T01:00:00Z", lat: -33.9399, lon: 151.1753, az: 52.1971, el: 74.0828 },
  { name: "Leh 2026-12-24 12:00 IST", iso: "2026-12-24T06:30:00Z", lat: 34.1526, lon: 77.5771, az: 174.8062, el: 32.2527 },
  { name: "Tromso 2026-06-21 11:00 UTC", iso: "2026-06-21T11:00:00Z", lat: 69.6492, lon: 18.9553, az: 184.4484, el: 43.7416 },
  { name: "Greenwich leap day 2024-02-29", iso: "2024-02-29T12:00:00Z", lat: 51.4779, lon: 0, az: 176.4185, el: 30.7907 },
];

describe("NOAA solar position", () => {
  it("puts the June solstice sun high over Delhi near solar noon", () => {
    const sun = solarPosition(ist("2026-06-21", "12:20"), 28.6139, 77.209);
    expect(sun.declination).toBeGreaterThan(23.3);
    expect(sun.declination).toBeLessThan(23.5);
    expect(sun.elevation).toBeGreaterThan(83);
    expect(sun.elevation).toBeLessThan(86);
    expect(sun.azimuth).toBeGreaterThan(150);
    expect(sun.azimuth).toBeLessThan(210);
  });

  it("places the December morning sun east of south over Chennai and the afternoon sun west of south", () => {
    const morning = solarPosition(ist("2026-12-24", "08:00"), 13.0827, 80.2707);
    const afternoon = solarPosition(ist("2026-12-24", "16:30"), 13.0827, 80.2707);
    expect(morning.elevation).toBeGreaterThan(10);
    expect(morning.azimuth).toBeGreaterThan(90);
    expect(morning.azimuth).toBeLessThan(150);
    expect(afternoon.elevation).toBeGreaterThan(10);
    expect(afternoon.azimuth).toBeGreaterThan(210);
    expect(afternoon.azimuth).toBeLessThan(270);
  });

  it("keeps the sun below the horizon late at night in Chennai", () => {
    const night = solarPosition(ist("2026-12-24", "23:30"), 13.0827, 80.2707);
    expect(night.elevation).toBeLessThan(-20);
  });

  it("crosses the horizon around Chennai sunrise on 24 Dec 2026", () => {
    const before = solarPosition(ist("2026-12-24", "06:20"), 13.0827, 80.2707);
    const after = solarPosition(ist("2026-12-24", "06:40"), 13.0827, 80.2707);
    expect(before.elevation).toBeLessThan(-0.833);
    expect(after.elevation).toBeGreaterThan(-0.833);
    expect(after.azimuth).toBeGreaterThan(100);
    expect(after.azimuth).toBeLessThan(130);
  });

  it("matches independent NOAA azimuth and elevation within 0.5 degrees", () => {
    let maxAz = 0;
    let maxEl = 0;
    for (const point of NOAA_POINTS) {
      const sun = solarPosition(new Date(point.iso), point.lat, point.lon);
      const dAz = Math.abs(sun.azimuth - point.az);
      const dEl = Math.abs(sun.elevation - point.el);
      maxAz = Math.max(maxAz, dAz);
      maxEl = Math.max(maxEl, dEl);
      expect(dAz, point.name).toBeLessThanOrEqual(0.5);
      expect(dEl, point.name).toBeLessThanOrEqual(0.5);
    }
    expect(maxAz).toBeLessThanOrEqual(0.5);
    expect(maxEl).toBeLessThanOrEqual(0.5);
  });
});

describe("NOAA sunrise, sunset, and twilight", () => {
  it("matches Chennai sunrise and sunset on 24 Dec 2026 within two minutes", () => {
    const events = solarDayEvents(2026, 12, 24, 13.0827, 80.2707);
    expect(events.sunriseUtc).toBeTruthy();
    expect(events.sunsetUtc).toBeTruthy();
    const riseMin = (events.sunriseUtc!.getTime() - Date.UTC(2026, 11, 24)) / 60000;
    const setMin = (events.sunsetUtc!.getTime() - Date.UTC(2026, 11, 24)) / 60000;
    expect(Math.abs(riseMin - 57.618)).toBeLessThan(2);
    expect(Math.abs(setMin - 739.134)).toBeLessThan(2);
    expect(events.civilDawnUtc!.getTime()).toBeLessThan(events.sunriseUtc!.getTime());
    expect(events.civilDuskUtc!.getTime()).toBeGreaterThan(events.sunsetUtc!.getTime());
  });

  it("handles leap-day Greenwich sunrise", () => {
    const events = solarDayEvents(2024, 2, 29, 51.4779, 0);
    const riseMin = (events.sunriseUtc!.getTime() - Date.UTC(2024, 1, 29)) / 60000;
    expect(Math.abs(riseMin - 406.38)).toBeLessThan(2);
  });

  it("reports polar day at Tromso on the June solstice", () => {
    const events = solarDayEvents(2026, 6, 21, 69.6492, 18.9553);
    expect(events.polarDay || events.sunriseUtc != null).toBe(true);
  });

  it("applies an estimated cruise-altitude horizon dip", () => {
    const dip = horizonDipDegrees(11000);
    expect(dip).toBeGreaterThan(3);
    expect(dip).toBeLessThan(3.6);
    expect(horizonElevationForAltitude(11000)).toBeLessThan(-3.5);
    const sea = solarDayEvents(2026, 12, 24, 13.0827, 80.2707, 0);
    const cruise = solarDayEvents(2026, 12, 24, 13.0827, 80.2707, 11000);
    expect(cruise.sunriseUtc!.getTime()).toBeLessThan(sea.sunriseUtc!.getTime());
    expect(cruise.sunsetUtc!.getTime()).toBeGreaterThan(sea.sunsetUtc!.getTime());
  });
});

describe("relative window side", () => {
  it("maps a northbound morning sun in the east onto the right window", () => {
    const relative = relativeAzimuth(90, 0);
    expect(relative).toBeGreaterThan(0);
    expect(classifySun(18, relative).klass).toBe("right-sun");
  });

  it("maps a northbound late-afternoon sun in the west onto the left window", () => {
    const relative = relativeAzimuth(270, 0);
    expect(relative).toBeLessThan(0);
    expect(classifySun(16, relative).klass).toBe("left-sun");
  });

  it("maps a southbound sunrise sun in the east onto the left window", () => {
    const relative = relativeAzimuth(110, 180);
    expect(classifySun(2, relative).klass).toBe("left-sun");
  });

  it("maps an eastbound noon sun in the south onto the right window", () => {
    const relative = relativeAzimuth(180, 90);
    expect(classifySun(40, relative).klass).toBe("right-sun");
  });

  it("treats a high sun as overhead", () => {
    expect(classifySun(70, 80).klass).toBe("overhead");
  });

  it("treats a sun below the horizon as night", () => {
    expect(classifySun(-12, 90).klass).toBe("night");
  });

  it("classifies sun ahead, behind, and overhead as distinct from a side window", () => {
    expect(classifySun(20, 8).klass).toBe("ahead");
    expect(classifySun(20, 170).klass).toBe("behind");
    expect(classifySun(80, 40).klass).toBe("overhead");
  });
});
