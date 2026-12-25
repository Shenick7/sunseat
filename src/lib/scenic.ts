import { angleDelta, bearingDegrees, haversineKm, headingAlongPath, pointAlongPath, type SampledPath } from "./geo";
import { CIVIL_TWILIGHT_ELEVATION, HORIZON_ELEVATION } from "./solar";
import { formatClock } from "./time";
import type { JourneyResult, JourneySample } from "./journey";
import type { TravelMode, WindowSide } from "./types";

export type ScenicKind = "coast" | "hills" | "mountains" | "city" | "photo";
export type ScenicConfidence = "High" | "Medium" | "Estimated";

export interface ScenicFeature {
  id: string;
  name: string;
  kind: ScenicKind;
  lat: number;
  lon: number;
  maxKm: number;
  modes: TravelMode[];
  corridorKeys: [string, string][];
  extraPoints?: { lat: number; lon: number }[];
  allowAhead?: boolean;
  note: string;
}

export interface ScenicOpportunity {
  id: string;
  name: string;
  kind: ScenicKind;
  side: WindowSide | "both" | "ahead";
  startMin: number;
  endMin: number;
  startLabel: string;
  endLabel: string;
  minDistanceKm: number;
  confidence: ScenicConfidence;
  wording: string;
  note: string;
}

export interface PhotoWindow {
  id: string;
  kind: "golden-hour" | "blue-hour" | "sunrise" | "sunset";
  startMin: number;
  endMin: number;
  startLabel: string;
  endLabel: string;
  side: WindowSide | "ahead" | "behind" | "either";
  wording: string;
}

const FEATURES: ScenicFeature[] = [
  {
    id: "arabian-sea-konkan",
    name: "Arabian Sea coastline",
    kind: "coast",
    lat: 16.99,
    lon: 73.22,
    maxKm: 28,
    modes: ["train", "bus"],
    corridorKeys: [
      ["mumbai", "goa"],
      ["mumbai", "margao"],
      ["mumbai", "panaji"],
      ["mumbai", "madgaon"],
    ],
    note: "The Konkan railway and coastal highway run inland of the Arabian Sea. Sea views depend on cuttings, vegetation, and haze.",
  },
  {
    id: "western-ghats-konkan",
    name: "Western Ghats ridgeline",
    kind: "hills",
    lat: 17.45,
    lon: 73.78,
    maxKm: 45,
    modes: ["train", "bus"],
    corridorKeys: [
      ["mumbai", "goa"],
      ["mumbai", "margao"],
      ["mumbai", "panaji"],
      ["mumbai", "madgaon"],
    ],
    note: "The Western Ghats lie east of the Konkan corridor. Ridge visibility depends on weather and the exact track alignment.",
  },
  {
    id: "javadi-hills",
    name: "Javadi Hills / Eastern Ghats foothills",
    kind: "hills",
    lat: 12.55,
    lon: 78.85,
    maxKm: 40,
    modes: ["train", "bus"],
    corridorKeys: [["chennai", "bengaluru"]],
    note: "Hill country around the Jolarpettai–Bangarapet climb. Views are potential landscape and hill views, not guaranteed landmarks.",
  },
  {
    id: "shivalik-kalka-shimla",
    name: "Shivalik mountain scenery",
    kind: "mountains",
    lat: 30.95,
    lon: 77.08,
    maxKm: 25,
    modes: ["train"],
    corridorKeys: [["kalka", "shimla"]],
    note: "The Kalka–Shimla railway climbs the Shivalik hills. Tunnels, cuttings, and reversals can hide or swap the view.",
  },
  {
    id: "himalaya-leh-approach",
    name: "Himalayan range on the Leh approach",
    kind: "mountains",
    lat: 33.98,
    lon: 77.45,
    maxKm: 160,
    modes: ["flight"],
    corridorKeys: [["delhi", "leh"]],
    extraPoints: [
      { lat: 33.98, lon: 76.02 },
      { lat: 34.05, lon: 77.7 },
      { lat: 32.7, lon: 77.2 },
    ],
    allowAhead: true,
    note: "High-altitude Himalayan views are possible on a Delhi–Leh flight when cloud and the actual airway allow. Great-circle heading is an estimate.",
  },
  {
    id: "mumbai-coast-departure",
    name: "Mumbai coastal departure",
    kind: "coast",
    lat: 19.09,
    lon: 72.82,
    maxKm: 40,
    modes: ["flight"],
    corridorKeys: [["mumbai", "dubai"]],
    note: "Coastal views near Mumbai depend on the departure runway, climb path, and cloud.",
  },
  {
    id: "dubai-city-approach",
    name: "Dubai coastal and city approach",
    kind: "city",
    lat: 25.2,
    lon: 55.27,
    maxKm: 45,
    modes: ["flight"],
    corridorKeys: [["mumbai", "dubai"]],
    note: "City and coast views near Dubai depend on the arrival runway, descent path, and visibility.",
  },
  {
    id: "nilgiri-hills",
    name: "Nilgiri hills",
    kind: "hills",
    lat: 11.41,
    lon: 76.7,
    maxKm: 35,
    modes: ["bus", "train"],
    corridorKeys: [["bengaluru", "ooty"]],
    note: "The Nilgiri ghat approach can open hill views. Forest cover and hairpin bends change which window sees the slope.",
  },
  {
    id: "bay-of-bengal-ecr",
    name: "Bay of Bengal / ECR coast",
    kind: "coast",
    lat: 12.62,
    lon: 80.22,
    maxKm: 16,
    extraPoints: [
      { lat: 12.98, lon: 80.27 },
      { lat: 12.50, lon: 80.18 },
      { lat: 12.19, lon: 79.96 },
      { lat: 11.93, lon: 79.85 },
    ],
    modes: ["bus", "train"],
    corridorKeys: [["chennai", "puducherry"]],
    note: "The East Coast Road runs close to the Bay of Bengal. Sea views depend on buildings, dunes, and weather.",
  },
];

function pairMatch(a: string, b: string, pair: [string, string]): boolean {
  return (a === pair[0] && b === pair[1]) || (a === pair[1] && b === pair[0]);
}

export function featuresForRoute(originKey: string, destKey: string, mode: TravelMode): ScenicFeature[] {
  return FEATURES.filter(
    (feature) => feature.modes.includes(mode) && feature.corridorKeys.some((pair) => pairMatch(originKey, destKey, pair)),
  );
}

export function viewingSide(heading: number, bearingToFeature: number): WindowSide | "ahead" | "behind" {
  const relative = angleDelta(heading, bearingToFeature);
  const abs = Math.abs(relative);
  if (abs < 28) return "ahead";
  if (abs > 152) return "behind";
  return relative > 0 ? "right" : "left";
}

function confidenceFor(distanceKm: number, maxKm: number, durationMin: number, routeConfidence: JourneyResult["routeConfidence"]): ScenicConfidence {
  if (routeConfidence === "Estimated") return "Estimated";
  if (distanceKm <= maxKm * 0.45 && durationMin >= 20 && routeConfidence === "High") return "High";
  if (distanceKm <= maxKm * 0.8 && durationMin >= 10) return "Medium";
  return "Estimated";
}

function samplePath(path: SampledPath, durationMin: number, samples: JourneySample[]): { minutes: number; lat: number; lon: number; heading: number }[] {
  if (samples.length > 0) {
    return samples.map((sample) => ({
      minutes: sample.minutes,
      lat: sample.lat,
      lon: sample.lon,
      heading: sample.heading,
    }));
  }
  const steps = Math.max(8, Math.ceil(durationMin / 10));
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const fraction = i / steps;
    const point = pointAlongPath(path, fraction);
    points.push({
      minutes: fraction * durationMin,
      lat: point.lat,
      lon: point.lon,
      heading: headingAlongPath(path, fraction),
    });
  }
  return points;
}

export function scenicOpportunities(result: JourneyResult): ScenicOpportunity[] {
  const features = featuresForRoute(result.origin.corridorKey, result.destination.corridorKey, result.mode);
  const daylightSamples = result.samples.filter((sample) => sample.elevation >= CIVIL_TWILIGHT_ELEVATION);
  // No daylight/twilight at all: no scenic views to recommend. (Previously
  // samplePath regenerated the full night path and recommended views at
  // midnight.)
  if (daylightSamples.length === 0) return [];
  const pathSamples = samplePath(result.path, result.durationMin, daylightSamples);
  const opportunities: ScenicOpportunity[] = [];

  for (const feature of features) {
    const hits: { minutes: number; side: WindowSide | "ahead"; distanceKm: number }[] = [];
    const targets = [{ lat: feature.lat, lon: feature.lon }, ...(feature.extraPoints ?? [])];
    for (const sample of pathSamples) {
      let best: { distanceKm: number; side: WindowSide | "ahead" | "behind" } | null = null;
      for (const target of targets) {
        const distanceKm = haversineKm(sample, target);
        if (distanceKm > feature.maxKm) continue;
        const bearing = bearingDegrees(sample, target);
        const side = viewingSide(sample.heading, bearing);
        if (side === "behind") continue;
        if (side === "ahead" && !feature.allowAhead) continue;
        if (!best || distanceKm < best.distanceKm) best = { distanceKm, side };
      }
      if (!best || (best.side !== "left" && best.side !== "right" && best.side !== "ahead")) continue;
      hits.push({ minutes: sample.minutes, side: best.side, distanceKm: best.distanceKm });
    }
    if (hits.length === 0) continue;

    const leftHits = hits.filter((hit) => hit.side === "left");
    const rightHits = hits.filter((hit) => hit.side === "right");
    const aheadHits = hits.filter((hit) => hit.side === "ahead");
    const dominant: WindowSide | "both" | "ahead" =
      leftHits.length === 0 && rightHits.length === 0 && aheadHits.length > 0
        ? "ahead"
        : leftHits.length > 0 && rightHits.length > 0 && Math.min(leftHits.length, rightHits.length) / hits.length > 0.35
          ? "both"
          : leftHits.length >= rightHits.length
            ? "left"
            : "right";
    const used = dominant === "both" ? hits : hits.filter((hit) => hit.side === dominant || (dominant !== "ahead" && hit.side === "ahead"));
    const startMin = used[0].minutes;
    const endMin = used[used.length - 1].minutes;
    const minDistanceKm = Math.min(...used.map((hit) => hit.distanceKm));
    const windowMin = Math.max(0, endMin - startMin);
    const startUtc = new Date(result.departureUtc.getTime() + startMin * 60000);
    const endUtc = new Date(result.departureUtc.getTime() + endMin * 60000);
    const confidence = confidenceFor(minDistanceKm, feature.maxKm, windowMin, result.routeConfidence);
    const sideText =
      dominant === "both" ? "either window, depending on the curve" : dominant === "ahead" ? "ahead, then either window as the range passes" : `${dominant} window`;
    opportunities.push({
      id: feature.id,
      name: feature.name,
      kind: feature.kind,
      side: dominant,
      startMin,
      endMin,
      startLabel: formatClock(startUtc, result.displayTz),
      endLabel: formatClock(endUtc, result.displayTz),
      minDistanceKm,
      confidence,
      wording: `Potential view — depends on weather and visibility. Recommended side: ${sideText}.`,
      note: feature.note,
    });
  }

  return opportunities.sort((a, b) => a.startMin - b.startMin);
}

function photoSide(sample: JourneySample): WindowSide | "ahead" | "behind" | "either" {
  if (sample.sunSide === "left" || sample.sunSide === "right") return sample.sunSide;
  if (sample.sunSide === "ahead" || sample.sunSide === "behind") return sample.sunSide;
  return "either";
}

function collectBands(
  samples: JourneySample[],
  predicate: (sample: JourneySample) => boolean,
): { start: JourneySample; end: JourneySample }[] {
  const bands: { start: JourneySample; end: JourneySample }[] = [];
  let start: JourneySample | null = null;
  let prev: JourneySample | null = null;
  for (const sample of samples) {
    if (predicate(sample)) {
      if (!start) start = sample;
      prev = sample;
    } else if (start && prev) {
      bands.push({ start, end: prev });
      start = null;
      prev = null;
    }
  }
  if (start && prev) bands.push({ start, end: prev });
  return bands;
}

export function photographyWindows(result: JourneyResult): PhotoWindow[] {
  const windows: PhotoWindow[] = [];
  const golden = collectBands(
    result.samples,
    (sample) => sample.elevation >= HORIZON_ELEVATION && sample.elevation <= 6,
  );
  const blue = collectBands(
    result.samples,
    (sample) => sample.elevation >= CIVIL_TWILIGHT_ELEVATION && sample.elevation < HORIZON_ELEVATION,
  );

  golden.forEach((band, index) => {
    const rising = band.start.elevation < band.end.elevation || band.start.minutes < 5;
    windows.push({
      id: `golden-${index}`,
      kind: "golden-hour",
      startMin: band.start.minutes,
      endMin: band.end.minutes,
      startLabel: formatClock(band.start.utc, result.displayTz),
      endLabel: formatClock(band.end.utc, result.displayTz),
      side: photoSide(band.start.elevation <= band.end.elevation ? band.end : band.start),
      wording: rising
        ? "Golden hour — low sun, warmer light. Potential photography window; cloud can hide it."
        : "Golden hour — low sun, warmer light. Potential photography window; cloud can hide it.",
    });
  });

  blue.forEach((band, index) => {
    windows.push({
      id: `blue-${index}`,
      kind: "blue-hour",
      startMin: band.start.minutes,
      endMin: band.end.minutes,
      startLabel: formatClock(band.start.utc, result.displayTz),
      endLabel: formatClock(band.end.utc, result.displayTz),
      side: "either",
      wording: "Blue hour — civil twilight. Potential photography window; not a guarantee of colour or visibility.",
    });
  });

  for (const event of result.events) {
    windows.push({
      id: `${event.kind}-${event.minutes}`,
      kind: event.kind,
      startMin: Math.max(0, event.minutes - 12),
      endMin: Math.min(result.durationMin, event.minutes + 12),
      startLabel: event.timeLabel,
      endLabel: event.timeLabel,
      side: event.side === "left" || event.side === "right" ? event.side : event.side === "ahead" || event.side === "behind" ? event.side : "either",
      wording: `${event.kind === "sunrise" ? "Sunrise" : "Sunset"} near ${event.placeLabel}. Potential view — depends on weather and visibility.`,
    });
  }

  return windows.sort((a, b) => a.startMin - b.startMin);
}

export function scenicCorridorIds(): string[] {
  return FEATURES.map((feature) => feature.id);
}
