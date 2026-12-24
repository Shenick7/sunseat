import { describe, expect, it, beforeEach } from "vitest";
import { compareComfort, scoreSide } from "./comfort";
import { analyzeJourney } from "./journey";
import { getPlace } from "./places";
import { photographyWindows, scenicOpportunities, viewingSide } from "./scenic";
import { encodeShareParams, parseShareParams } from "./shareUrl";
import { zonedTimeToUtc } from "./time";
import {
  buildForecastUrl,
  clearWeatherCache,
  loadJourneyWeather,
  midpoint,
  parseOpenMeteo,
  summariseJourneyWeather,
  weatherCodeLabel,
} from "./weather";
import { assertCompleteDictionaries, dictionaryKeys, translate } from "../i18n";
import type { Place, TravelMode } from "./types";

function place(id: string): Place {
  const found = getPlace(id);
  if (!found) throw new Error(`Missing place ${id}`);
  return found;
}

function run(originId: string, destId: string, mode: TravelMode, isoDate: string, clock: string, durationMin: number) {
  const origin = place(originId);
  const [year, month, day] = isoDate.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  return analyzeJourney({
    mode,
    origin,
    destination: place(destId),
    departureUtc: zonedTimeToUtc(year, month, day, hour, minute, origin.tz),
    durationMin,
    priority: "shade",
  });
}

const sampleForecast = {
  latitude: 13.08,
  longitude: 80.27,
  timezone: "UTC",
  hourly: {
    time: ["2026-12-24T02:00", "2026-12-24T03:00", "2026-12-24T04:00", "2026-12-24T05:00"],
    cloud_cover: [80, 85, 90, 70],
    temperature_2m: [24, 25, 26, 26],
    uv_index: [1, 3, 5, 4],
    precipitation_probability: [10, 20, 15, 5],
    visibility: [8000, 6000, 4000, 9000],
    weather_code: [2, 3, 3, 1],
  },
};

describe("i18n dictionaries", () => {
  it("keeps Hindi and Tamil complete and non-empty", () => {
    expect(assertCompleteDictionaries()).toEqual([]);
    expect(dictionaryKeys().length).toBeGreaterThan(80);
    expect(translate("hi", "productName")).toBe("SunSeat");
    expect(translate("ta", "tabScenic")).toMatch(/காட்சி/);
    expect(translate("en", "shadeHeadline", { window: "LEFT Window", pct: 80 })).toMatch(/estimated shade/);
  });
});

describe("share URL restoration", () => {
  it("round-trips route, mode, date, time, duration, preference, and layout", () => {
    const encoded = encodeShareParams({
      mode: "train",
      originId: "station-csmt",
      destId: "station-mao",
      date: "2026-12-25",
      time: "07:30",
      durationMin: 420,
      priority: "views",
      layoutId: "3a",
    });
    const parsed = parseShareParams(encoded.toString());
    expect(parsed).toMatchObject({
      mode: "train",
      originId: "station-csmt",
      destId: "station-mao",
      date: "2026-12-25",
      time: "07:30",
      durationMin: 420,
      priority: "views",
      layoutId: "3a",
    });
  });
});

describe("weather parsing and fallback", () => {
  beforeEach(() => {
    clearWeatherCache();
  });

  it("parses Open-Meteo hourly fields and labels weather codes", () => {
    const forecast = parseOpenMeteo(sampleForecast, 1_700_000_000_000);
    expect(forecast?.hours).toHaveLength(4);
    expect(forecast?.hours[0].cloudCoverPct).toBe(80);
    expect(weatherCodeLabel(45)).toBe("Fog");
    const summary = summariseJourneyWeather(
      forecast!,
      new Date("2026-12-24T02:30:00Z"),
      new Date("2026-12-24T04:30:00Z"),
    );
    expect(summary?.cloudSoftensSun).toBe(true);
    expect(summary?.meanCloudCoverPct).toBeGreaterThan(60);
  });

  it("requests only the rounded route midpoint and falls back when fetch fails", async () => {
    const mid = midpoint({ lat: 13.0827, lon: 80.2707 }, { lat: 12.9716, lon: 77.5946 });
    expect(mid.lat).toBe(13.03);
    expect(buildForecastUrl(mid.lat, mid.lon)).toContain("api.open-meteo.com");
    expect(buildForecastUrl(mid.lat, mid.lon)).not.toContain("apikey");

    const failed = await loadJourneyWeather({
      origin: { lat: 13.08, lon: 80.27 },
      destination: { lat: 12.97, lon: 77.59 },
      start: new Date("2026-12-24T02:30:00Z"),
      end: new Date("2026-12-24T08:00:00Z"),
      online: true,
      fetchImpl: async () => {
        throw new Error("network down");
      },
    });
    expect(failed.status).toBe("unavailable");
    expect(failed.notice).toMatch(/astronomical/i);

    const offline = await loadJourneyWeather({
      origin: { lat: 13.08, lon: 80.27 },
      destination: { lat: 12.97, lon: 77.59 },
      start: new Date("2026-12-24T02:30:00Z"),
      end: new Date("2026-12-24T08:00:00Z"),
      online: false,
    });
    expect(offline.status).toBe("offline");
  });

  it("uses a successful forecast for the journey window", async () => {
    const ready = await loadJourneyWeather({
      origin: { lat: 13.08, lon: 80.27 },
      destination: { lat: 12.97, lon: 77.59 },
      start: new Date("2026-12-24T02:30:00Z"),
      end: new Date("2026-12-24T05:00:00Z"),
      online: true,
      now: Date.parse("2026-12-24T02:00:00Z"),
      fetchImpl: async () =>
        new Response(JSON.stringify(sampleForecast), { status: 200, headers: { "Content-Type": "application/json" } }),
    });
    expect(ready.status).toBe("ready");
    expect(ready.forecast?.hours.length).toBe(4);
  });
});

describe("scenic side math and photography", () => {
  it("places a feature on the right when heading south and the feature is west", () => {
    expect(viewingSide(180, 270)).toBe("right");
    expect(viewingSide(0, 270)).toBe("left");
    expect(viewingSide(180, 90)).toBe("left");
  });

  it("recommends the sea side on Mumbai to Goa and flips on the reverse run", () => {
    const outbound = scenicOpportunities(run("station-csmt", "station-mao", "train", "2026-12-24", "07:30", 420));
    const inbound = scenicOpportunities(run("station-mao", "station-csmt", "train", "2026-12-24", "07:30", 420));
    const seaOut = outbound.find((item) => item.id === "arabian-sea-konkan");
    const seaIn = inbound.find((item) => item.id === "arabian-sea-konkan");
    expect(seaOut).toBeTruthy();
    expect(seaIn).toBeTruthy();
    expect(seaOut?.side).toBe("right");
    expect(seaIn?.side).toBe("left");
    expect(seaOut?.wording).toMatch(/Potential view/);
  });

  it("finds validated scenic corridors for the required example routes", () => {
    const pairs: [string, string, TravelMode, string][] = [
      ["station-mas", "station-sbc", "train", "javadi-hills"],
      ["station-klk", "station-sml", "train", "shivalik-kalka-shimla"],
      ["airport-del", "airport-ixl", "flight", "himalaya-leh-approach"],
      ["airport-bom", "airport-dxb", "flight", "dubai-city-approach"],
      ["city-bengaluru", "city-ooty", "bus", "nilgiri-hills"],
      ["city-chennai", "city-puducherry", "bus", "bay-of-bengal-ecr"],
    ];
    for (const [originId, destId, mode, featureId] of pairs) {
      const hits = scenicOpportunities(run(originId, destId, mode, "2026-12-24", "08:00", mode === "flight" ? 180 : 300));
      expect(hits.some((item) => item.id === featureId), `${originId}-${destId}`).toBe(true);
    }
  });

  it("lists photography windows from solar elevation without guaranteeing visibility", () => {
    const evening = run("station-mas", "station-sbc", "train", "2026-12-24", "16:00", 180);
    const photos = photographyWindows(evening);
    expect(photos.every((item) => /Potential|depends on weather/i.test(item.wording) || item.kind === "golden-hour" || item.kind === "blue-hour")).toBe(
      true,
    );
  });
});

describe("comfort score", () => {
  it("scores the shaded side higher and stays within 0-100", () => {
    const result = run("station-mas", "station-sbc", "train", "2026-12-24", "08:00", 300);
    const comparison = compareComfort(result, null);
    expect(comparison.left.score).toBeGreaterThanOrEqual(0);
    expect(comparison.right.score).toBeLessThanOrEqual(100);
    if (result.leftShadePct > result.rightShadePct + 8) {
      expect(comparison.left.score).toBeGreaterThan(comparison.right.score);
    }
    const cloudy = scoreSide(result, "left", 90);
    const clear = scoreSide(result, "left", 0);
    expect(cloudy.score).toBeGreaterThanOrEqual(clear.score);
    expect(comparison.formula).toMatch(/not a medical/i);
  });
});
