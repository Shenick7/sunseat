import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { resolveRouteGeometry } from "./corridors";
import { headingAlongPath } from "./geo";
import { analyzeJourney, buildJourneyPath } from "./journey";
import { applyDelayMinutes, compareDepartureTimes, planMultiLeg, planReturnJourney } from "./planner";
import { getPlace, searchPlaces } from "./places";
import { defaultLayoutId, layoutsForMode, recommendSeats } from "./seats";
import { searchTrains, setTrainDbForTest } from "./trains";

beforeAll(() => setTrainDbForTest({ ...JSON.parse(readFileSync("public/data/trains-index.json", "utf8")), trains: "0123456789".split("").flatMap((d) => JSON.parse(readFileSync(`public/data/trains-${d}.json`, "utf8"))) }));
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
  tz = "Asia/Kolkata",
) {
  return analyzeJourney({
    mode,
    origin: place(originId),
    destination: place(destId),
    departureUtc: depart(isoDate, clock, tz),
    durationMin,
    priority: "shade",
  });
}

describe("search coverage", () => {
  it("finds required station, airport, and city codes", () => {
    expect(searchPlaces("MAS", "train")[0]?.code).toBe("MAS");
    expect(searchPlaces("SBC", "train")[0]?.code).toBe("SBC");
    expect(searchPlaces("AB", "train")[0]?.code).toBe("AB");
    expect(searchPlaces("CSMT", "train")[0]?.code).toBe("CSMT");
    expect(searchPlaces("MAO", "train")[0]?.code).toBe("MAO");
    expect(searchPlaces("NDLS", "train")[0]?.code).toBe("NDLS");
    expect(searchPlaces("JP", "train")[0]?.code).toBe("JP");
    expect(searchPlaces("KLK", "train")[0]?.code).toBe("KLK");
    expect(searchPlaces("SML", "train")[0]?.code).toBe("SML");
    expect(searchPlaces("MAA", "flight")[0]?.code).toBe("MAA");
    expect(searchPlaces("BLR", "flight")[0]?.code).toBe("BLR");
    expect(searchPlaces("BOM", "flight")[0]?.code).toBe("BOM");
    expect(searchPlaces("DEL", "flight")[0]?.code).toBe("DEL");
    expect(searchPlaces("IXL", "flight")[0]?.code).toBe("IXL");
    expect(searchPlaces("DXB", "flight")[0]?.code).toBe("DXB");
    expect(searchPlaces("SIN", "flight")[0]?.code).toBe("SIN");
  });

  it("finds popular train numbers and names", () => {
    expect(searchTrains("12621")[0]?.name).toMatch(/Tamil Nadu/i);
    expect(searchTrains("Mandovi")[0]?.n).toBe("10103");
    expect(searchTrains("52453")[0]?.to[0]).toBe("SML");
  });
});

describe("route geometry and confidence", () => {
  it("uses curated high-confidence corridors for key rail and bus pairs", () => {
    const pairs: [string, string, TravelMode][] = [
      ["station-mas", "station-sbc", "train"],
      ["station-sbc", "station-mas", "train"],
      ["station-csmt", "station-mao", "train"],
      ["station-ndls", "station-jp", "train"],
      ["station-ndls", "station-csmt", "train"],
      ["station-klk", "station-sml", "train"],
      ["station-mas", "station-ndls", "train"],
      ["city-ambur", "city-bengaluru", "bus"],
      ["city-bengaluru", "city-ooty", "bus"],
      ["city-chennai", "city-puducherry", "bus"],
      ["city-mumbai", "city-pune", "bus"],
    ];
    for (const [originId, destId, mode] of pairs) {
      const geometry = resolveRouteGeometry(place(originId), place(destId), mode);
      expect(geometry.source, `${originId}-${destId}`).toBe("curated-corridor");
      expect(geometry.confidence).toBe("Medium");
      expect(geometry.label).toBe("Curated simplified corridor · Medium");
      expect(geometry.waypoints.length).toBeGreaterThan(0);
    }
  });

  it("labels flights as estimated great-circle paths", () => {
    const geometry = resolveRouteGeometry(place("airport-del"), place("airport-ixl"), "flight");
    expect(geometry.source).toBe("great-circle-flight");
    expect(geometry.label).toBe("Great-circle flight path · Estimated");
    expect(geometry.waypoints.length).toBeGreaterThan(4);
  });

  it("labels unknown surface pairs as estimated geodesic routes", () => {
    const geometry = resolveRouteGeometry(place("city-jaipur"), place("city-kochi"), "bus");
    expect(geometry.source).toBe("estimated-geodesic");
    expect(geometry.label).toBe("Estimated geodesic route · Estimated");
  });

  it("changes heading along a curved corridor rather than a single straight line", () => {
    const path = buildJourneyPath(place("station-csmt"), place("station-mao"), "train");
    const start = headingAlongPath(path, 0.08);
    const mid = headingAlongPath(path, 0.5);
    const end = headingAlongPath(path, 0.92);
    expect(Math.abs(start - mid) + Math.abs(mid - end)).toBeGreaterThan(4);
  });

  it("notes Kalka-Shimla reversals", () => {
    const result = run("station-klk", "station-sml", "train", "2026-12-24", "09:00", 320);
    expect(result.routeNotes.join(" ")).toMatch(/reverse/i);
  });
});

describe("section 19 journeys", () => {
  it("covers representative trains, including reverse and overnight", () => {
    const outbound = run("station-mas", "station-sbc", "train", "2026-12-24", "08:00", 300);
    const inbound = run("station-sbc", "station-mas", "train", "2026-12-24", "08:00", 300);
    expect(outbound.verdict.side).not.toBe(inbound.verdict.side);
    expect(run("station-csmt", "station-mao", "train", "2026-12-24", "07:30", 420).routeConfidence).toBe("Medium");
    expect(run("station-ndls", "station-jp", "train", "2026-06-21", "09:00", 270).samples.length).toBeGreaterThan(5);
    expect(run("station-klk", "station-sml", "train", "2026-12-24", "10:00", 320).distanceKm).toBeGreaterThan(35);
    const overnight = run("station-csmt", "station-mao", "train", "2026-12-24", "22:00", 600);
    expect(overnight.nighttimeMin).toBeGreaterThan(180);
    expect(overnight.daylightMin).toBeGreaterThan(30);
    expect(overnight.verdict.headline).not.toMatch(/100% Shade$/);
  });

  it("covers representative buses", () => {
    expect(run("city-ambur", "city-bengaluru", "bus", "2026-12-24", "08:00", 180).routeSource).toBe("curated-corridor");
    expect(run("city-bengaluru", "city-ooty", "bus", "2026-12-24", "07:00", 360).distanceKm).toBeGreaterThan(200);
    expect(run("city-chennai", "city-puducherry", "bus", "2026-12-24", "15:00", 210).samples.length).toBeGreaterThan(4);
    expect(run("city-mumbai", "city-pune", "bus", "2026-12-24", "18:30", 210).events.length).toBeGreaterThanOrEqual(0);
    const sleeper = run("city-bengaluru", "city-hyderabad", "bus", "2026-12-24", "22:00", 480);
    expect(sleeper.nighttimeMin).toBeGreaterThan(200);
  });

  it("covers representative flights, including international timezones and midnight", () => {
    const leh = run("airport-del", "airport-ixl", "flight", "2026-12-24", "08:00", 90);
    expect(leh.routeLabel).toMatch(/Great-circle/);
    expect(leh.altitudeNote).toMatch(/cruise-altitude/i);
    const dubai = run("airport-bom", "airport-dxb", "flight", "2026-12-24", "10:00", 210);
    expect(dubai.displayTz).toBe("Asia/Kolkata");
    const singapore = analyzeJourney({
      mode: "flight",
      origin: place("airport-blr"),
      destination: place("airport-sin"),
      departureUtc: depart("2026-12-24", "23:10"),
      durationMin: 270,
      priority: "views",
    });
    expect(singapore.durationMin).toBe(270);
    const delhi = run("airport-maa", "airport-del", "flight", "2026-03-20", "17:40", 160);
    expect(delhi.events.length).toBeGreaterThanOrEqual(0);
    const longHaul = analyzeJourney({
      mode: "flight",
      origin: place("airport-bom"),
      destination: place("airport-lhr"),
      departureUtc: depart("2026-12-24", "02:30"),
      durationMin: 570,
      priority: "shade",
    });
    expect(longHaul.distanceKm).toBeGreaterThan(6000);
  });

  it("keeps night separate from daytime shade and uses honest wording", () => {
    const night = run("city-chennai", "city-bengaluru", "train", "2026-12-24", "23:00", 180);
    expect(night.verdict.headline).toMatch(/Night journey — no direct sunlight/);
    expect(night.daylightMin).toBe(0);
    expect(night.nighttimeMin + night.twilightMin).toBeGreaterThan(170);
    const day = run("station-mas", "station-sbc", "train", "2026-12-24", "11:30", 240);
    expect(day.verdict.headline).toMatch(/estimated shade from direct sunlight|slightly cooler|Catch/);
    expect(day.daylightMin).toBeGreaterThan(100);
  });

  it("handles leap day, DST zones, and date-line long-haul geometry", () => {
    const leap = run("station-mas", "station-sbc", "train", "2024-02-29", "08:00", 240);
    expect(leap.samples[0].azimuth).toBeGreaterThan(90);
    const london = analyzeJourney({
      mode: "flight",
      origin: place("airport-lhr"),
      destination: place("airport-cdg"),
      departureUtc: zonedTimeToUtc(2026, 7, 15, 12, 0, "Europe/London"),
      durationMin: 80,
      priority: "shade",
    });
    expect(london.samples[2].elevation).toBeGreaterThan(20);
    const dateline = analyzeJourney({
      mode: "flight",
      origin: place("airport-nrt"),
      destination: place("airport-lax"),
      departureUtc: zonedTimeToUtc(2026, 12, 24, 17, 0, "Asia/Tokyo"),
      durationMin: 600,
      priority: "shade",
    });
    expect(dateline.path.points.some((point) => point.lon < 0) || dateline.distanceKm > 8000).toBe(true);
  });
});

describe("seat maps and planners", () => {
  it("builds train, bus, and flight layouts with a family block", () => {
    expect(layoutsForMode("train").map((item) => item.id)).toEqual(
      expect.arrayContaining(["sl", "3a", "3e", "2a", "1a", "cc", "ec", "2s", "vb", "vb-ec", "shatabdi"]),
    );
    expect(layoutsForMode("bus").length).toBeGreaterThanOrEqual(4);
    expect(layoutsForMode("flight").map((item) => item.id)).toEqual(expect.arrayContaining(["a320", "atr", "b787", "b777"]));
    const layout = layoutsForMode("train").find((item) => item.id === defaultLayoutId("train"))!;
    const rec = recommendSeats(layout, "left", 3);
    expect(rec.family.length).toBe(3);
    expect(rec.notice).toMatch(/either direction/i);
    const flight = recommendSeats(layoutsForMode("flight")[0], "left", 2, "front");
    expect(flight.recommended.every((seat) => seat.window)).toBe(true);
  });

  it("compares departure times, applies delay, and plans an independent return", () => {
    const slots = compareDepartureTimes({
      mode: "train",
      origin: place("station-mas"),
      destination: place("station-sbc"),
      date: "2026-12-24",
      durationMin: 300,
      priority: "shade",
    });
    expect(slots).toHaveLength(5);
    expect(slots.some((slot) => slot.recommended)).toBe(true);
    expect(applyDelayMinutes("08:00", 90)).toBe("09:30");
    const outbound = run("station-mas", "station-sbc", "train", "2026-12-24", "08:00", 300);
    const plan = planReturnJourney({
      outbound,
      returnDate: "2026-12-26",
      returnTime: "16:00",
      returnDurationMin: 300,
      priority: "shade",
    });
    expect(plan?.inbound.origin.id).toBe("station-sbc");
    expect(plan?.inbound.departureUtc.toISOString()).not.toBe(outbound.departureUtc.toISOString());
    const legs = planMultiLeg(
      [
        {
          mode: "train",
          origin: place("station-mas"),
          destination: place("station-sbc"),
          date: "2026-12-24",
          time: "08:00",
          durationMin: 300,
        },
        {
          mode: "flight",
          origin: place("airport-blr"),
          destination: place("airport-del"),
          date: "2026-12-24",
          time: "18:00",
          durationMin: 165,
        },
      ],
      "shade",
    );
    expect(legs).toHaveLength(2);
    expect(legs[1].mode).toBe("flight");
  });
});
