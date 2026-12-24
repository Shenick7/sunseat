import { describe, expect, it } from "vitest";
import { classifySun, relativeAzimuth } from "./journey";
import { solarPosition } from "./solar";
import { zonedTimeToUtc } from "./time";

function ist(isoDate: string, clock: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  return zonedTimeToUtc(year, month, day, hour, minute, "Asia/Kolkata");
}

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
});
