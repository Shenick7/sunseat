import { beforeEach, describe, expect, it } from "vitest";
import { getPlace } from "./places";
import {
  METAR_SOURCE_LABEL,
  METAR_URL,
  clearMetarMemory,
  conditionFromObservation,
  formatObservedAtIst,
  hintsFromObservations,
  loadAirportConditions,
  parseMetarFeed,
  routeIndianAirports,
} from "./metar";

const sampleFeed = {
  source: { id: "noaa-metar", name: "NOAA AviationWeather.gov METAR" },
  status: "ok",
  data: [
    {
      icao: "VIDP",
      iata: "DEL",
      city: "Delhi",
      visibKm: 2.5,
      wxCode: "BR",
      wxLabel: "Mist",
      observedAtUTC: "2027-01-01T19:30:00.000Z",
      rawOb: "METAR VIDP 011930Z 25004KT 2500 BR FEW100 10/06 Q1019 NOSIG",
    },
    {
      icao: "VOBL",
      iata: "BLR",
      city: "Bengaluru",
      visibKm: 6,
      wxCode: "CLR",
      wxLabel: "Clear / Fair",
      observedAtUTC: "2027-01-01T19:30:00.000Z",
      rawOb: "METAR VOBL 011930Z 09006KT 6000 NSC 18/11 Q1020 NOSIG",
    },
    {
      icao: "VABB",
      iata: "BOM",
      city: "Mumbai",
      visibKm: 8,
      wxCode: "OVC",
      wxLabel: "Overcast",
      observedAtUTC: "2027-01-01T19:30:00.000Z",
      rawOb: "METAR VABB 011930Z 08003KT 8000 OVC020 27/18 Q1014 NOSIG",
    },
  ],
};

describe("airport METAR hint", () => {
  beforeEach(() => {
    clearMetarMemory();
  });

  it("requests only the shared public METAR URL and names the NOAA source", () => {
    expect(METAR_URL).toBe("https://india-intel-worker.darshancalendar.workers.dev/v1/public/metar");
    expect(METAR_URL).not.toContain("open-meteo");
    expect(METAR_SOURCE_LABEL).toBe("NOAA AviationWeather METAR");
  });

  it("selects Indian airports on the route and ignores stations and foreign airports", () => {
    const delhi = getPlace("airport-del")!;
    const mumbai = getPlace("airport-bom")!;
    const dubai = getPlace("airport-dxb")!;
    const station = getPlace("station-mas")!;
    expect(routeIndianAirports(delhi, mumbai).map((item) => item.iata)).toEqual(["DEL", "BOM"]);
    expect(routeIndianAirports(delhi, dubai).map((item) => item.end)).toEqual(["departure"]);
    expect(routeIndianAirports(station, getPlace("station-sbc")!)).toEqual([]);
  });

  it("parses NOAA METAR rows and formats observation time in IST", () => {
    const observations = parseMetarFeed(sampleFeed);
    expect(observations).toHaveLength(3);
    expect(observations?.[0].iata).toBe("DEL");
    expect(formatObservedAtIst("2027-01-01T19:30:00.000Z")).toBe("02 Jan 2027, 01:00 IST");
    expect(parseMetarFeed({ source: { id: "open-meteo" }, status: "ok", data: sampleFeed.data })).toBeNull();
  });

  it("maps overcast and clear observations to view hints", () => {
    const observations = parseMetarFeed(sampleFeed)!;
    const overcast = conditionFromObservation(observations.find((item) => item.iata === "BOM")!);
    const clear = conditionFromObservation(observations.find((item) => item.iata === "BLR")!);
    expect(overcast.condition).toBe("overcast");
    expect(overcast.viewsLimited).toBe(true);
    expect(clear.condition).toBe("clear");
    expect(clear.viewsLimited).toBe(false);
  });

  it("hides uncovered airports and failed feeds without inventing data", async () => {
    const delhi = getPlace("airport-del")!;
    const leh = getPlace("airport-ixl")!;
    const hints = hintsFromObservations(
      routeIndianAirports(delhi, leh),
      parseMetarFeed(sampleFeed)!,
      Date.parse("2027-01-01T20:00:00.000Z"),
    );
    expect(hints).toHaveLength(1);
    expect(hints[0].iata).toBe("DEL");
    expect(hints[0].observedAtIst).toContain("IST");

    const failed = await loadAirportConditions({
      origin: delhi,
      destination: getPlace("airport-bom")!,
      online: true,
      fetchImpl: async () => {
        throw new Error("network down");
      },
    });
    expect(failed).toEqual([]);

    const offline = await loadAirportConditions({
      origin: delhi,
      destination: getPlace("airport-bom")!,
      online: false,
      fetchImpl: async () => {
        throw new Error("should not fetch offline");
      },
    });
    expect(offline).toEqual([]);
  });

  it("loads matching airport hints from a successful feed", async () => {
    const hints = await loadAirportConditions({
      origin: getPlace("airport-del")!,
      destination: getPlace("airport-bom")!,
      online: true,
      now: Date.parse("2027-01-01T20:00:00.000Z"),
      fetchImpl: async (url) => {
        expect(String(url)).toBe(METAR_URL);
        return new Response(JSON.stringify(sampleFeed), { status: 200, headers: { "Content-Type": "application/json" } });
      },
    });
    expect(hints.map((item) => item.iata)).toEqual(["DEL", "BOM"]);
    expect(hints[1].condition).toBe("overcast");
    expect(hints[0].freshnessMinutes).toBe(30);
  });
});
