import { describe, expect, it } from "vitest";
import { analyzeJourney, routeDistanceKm } from "./journey";
import { getPlace, searchPlaces, PLACES } from "./places";
import { trainDisplayName, type TrainRecord } from "./trains";
import { zonedTimeToUtc } from "./time";

const train = (name: string, from: string, to: string): TrainRecord => ({
  n: "12639", name, src: 0, days: "1111111", classes: null, valid: null, dep: "07:40", arr: "14:00", dur: 380,
  from: [null, from], to: [null, to], halts: 8,
});

describe("Dec 25 audit", () => {
  it("routes a picked train through its real timetable halts", () => {
    const origin = getPlace("station-mas")!;
    const destination = getPlace("station-sbc")!;
    const via = [
      { lat: 13.0833, lon: 79.6667, label: "Arakkonam" },
      { lat: 12.9693, lon: 79.1373, label: "Katpadi" },
      { lat: 12.5667, lon: 78.5667, label: "Jolarpettai" },
    ];
    const r = analyzeJourney({
      mode: "train", origin, destination, priority: "shade", durationMin: 380, via,
      departureUtc: zonedTimeToUtc(2026, 12, 25, 7, 40, "Asia/Kolkata"),
    });
    expect(r.routeSource).toBe("timetable-halts");
    expect(r.via).toEqual(via);
    expect(routeDistanceKm(origin, destination, "train", via)).toBeGreaterThan(300);
  });

  it("keeps the curated corridor when no halts are given", () => {
    const r = analyzeJourney({
      mode: "train", origin: getPlace("station-mas")!, destination: getPlace("station-sbc")!, priority: "shade",
      durationMin: 380, departureUtc: zonedTimeToUtc(2026, 12, 25, 7, 40, "Asia/Kolkata"),
    });
    expect(r.routeSource).toBe("curated-corridor");
  });

  it("ranks the city for buses and the main terminal for trains", () => {
    expect(searchPlaces("Chennai", "bus", 1)[0].kind).toBe("city");
    expect(searchPlaces("Mumbai", "bus", 1)[0].kind).toBe("city");
    expect(searchPlaces("Chennai", "train", 1)[0].code).toBe("MAS");
    expect(searchPlaces("Delhi", "train", 1)[0].code).toBe("NDLS");
    expect(searchPlaces("Tirupati", "train", 1)[0].code).toBe("TPTY");
    expect(searchPlaces("Chennai", "flight", 1)[0].code).toBe("MAA");
  });

  it("never shows made-up duplicate station codes", () => {
    expect(PLACES.some((p) => p.kind === "station" && /\d$/.test(p.code ?? ""))).toBe(false);
  });

  it("shortens timetable train names only when a real name remains", () => {
    expect(trainDisplayName(train("MGR Chennai Central KSR Bengaluru Brindavan Express", "MGR Chennai Central", "KSR Bengaluru"))).toBe("Brindavan Express");
    expect(trainDisplayName(train("Dadar Ballia Special", "Dadar", "Ballia"))).toBe("Dadar Ballia Special");
    expect(trainDisplayName(train("Lokmanya Tilak (T) Chennai Express", "Lokmanya Tilak (T)", "MGR Chennai Central"))).toBe("Lokmanya Tilak (T) Chennai Express");
  });
});
