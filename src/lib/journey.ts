import { corridorWaypoints } from "./corridors";
import {
  angleDelta,
  buildPath,
  haversineKm,
  headingAlongPath,
  pointAlongPath,
  type SampledPath,
} from "./geo";
import { nearestPlace } from "./places";
import { HORIZON_ELEVATION, isSunUp, solarPosition } from "./solar";
import { formatClock } from "./time";
import type { Place, Priority, SunSide, TravelMode, Waypoint, WindowSide } from "./types";

export type SegmentClass = "left-sun" | "right-sun" | "overhead" | "night" | "ahead" | "behind" | "twilight";

export interface JourneySample {
  minutes: number;
  utc: Date;
  lat: number;
  lon: number;
  heading: number;
  elevation: number;
  apparentElevation: number;
  azimuth: number;
  relativeAzimuth: number;
  klass: SegmentClass;
  sunSide: SunSide;
  glare: number;
  leftShaded: boolean;
  rightShaded: boolean;
  placeLabel: string;
}

export interface SunEvent {
  kind: "sunrise" | "sunset";
  utc: Date;
  minutes: number;
  lat: number;
  lon: number;
  side: SunSide;
  placeLabel: string;
  timeLabel: string;
}

export interface Verdict {
  side: WindowSide | "either";
  headline: string;
  detail: string;
  shadePct: number;
}

export interface JourneyResult {
  mode: TravelMode;
  origin: Place;
  destination: Place;
  departureUtc: Date;
  durationMin: number;
  distanceKm: number;
  samples: JourneySample[];
  leftShadePct: number;
  rightShadePct: number;
  leftHarshMin: number;
  rightHarshMin: number;
  events: SunEvent[];
  verdict: Verdict;
  path: SampledPath;
  displayTz: string;
}

export interface JourneyInput {
  mode: TravelMode;
  origin: Place;
  destination: Place;
  departureUtc: Date;
  durationMin: number;
  priority: Priority;
}

const SAMPLE_STEP_MIN = 10;
const OVERHEAD_ELEVATION = 62;
const HARSH_ELEVATION = 28;

export function estimateDurationMin(distanceKm: number, mode: TravelMode): number {
  let hours: number;
  if (mode === "flight") {
    hours = Math.max(0.75, distanceKm / 780 + 0.55);
  } else if (mode === "train") {
    const speed = distanceKm < 180 ? 42 : distanceKm < 500 ? 52 : 58;
    hours = Math.max(0.75, distanceKm / speed);
  } else {
    const speed = distanceKm < 120 ? 38 : distanceKm < 400 ? 46 : 50;
    hours = Math.max(0.6, distanceKm / speed);
  }
  return Math.max(30, Math.round((hours * 60) / 15) * 15);
}

export function routeDistanceKm(origin: Place, destination: Place, mode: TravelMode): number {
  return buildJourneyPath(origin, destination, mode).totalKm;
}

export function buildJourneyPath(origin: Place, destination: Place, mode: TravelMode): SampledPath {
  const via = corridorWaypoints(origin.corridorKey, destination.corridorKey, mode);
  const waypoints: Waypoint[] = [
    { lat: origin.lat, lon: origin.lon, label: origin.city },
    ...via,
    { lat: destination.lat, lon: destination.lon, label: destination.city },
  ];
  return buildPath(waypoints);
}

export function relativeAzimuth(sunAzimuth: number, heading: number): number {
  return angleDelta(heading, sunAzimuth);
}

export function classifySun(elevation: number, relative: number): {
  klass: SegmentClass;
  sunSide: SunSide;
  glare: number;
} {
  if (elevation < -6) {
    return { klass: "night", sunSide: "none", glare: 0 };
  }
  if (!isSunUp(elevation)) {
    return { klass: "twilight", sunSide: "none", glare: 0 };
  }
  if (elevation >= OVERHEAD_ELEVATION) {
    return { klass: "overhead", sunSide: "none", glare: 0.12 };
  }

  const absRel = Math.abs(relative);
  const sideAlign = Math.abs(Math.sin((relative * Math.PI) / 180));
  const elevFactor =
    elevation < 6 ? 0.55 + elevation / 12 : elevation < 30 ? 1 : elevation < 55 ? 1 - ((elevation - 30) / 25) * 0.72 : 0.18;
  const glare = Math.max(0, sideAlign * elevFactor);

  if (absRel < 22) {
    return { klass: "ahead", sunSide: "ahead", glare: glare * 0.35 };
  }
  if (absRel > 158) {
    return { klass: "behind", sunSide: "behind", glare: glare * 0.25 };
  }
  if (relative > 0) {
    return { klass: "right-sun", sunSide: "right", glare };
  }
  return { klass: "left-sun", sunSide: "left", glare };
}

function sideShaded(klass: SegmentClass, side: WindowSide): boolean {
  if (side === "left") return klass !== "left-sun";
  return klass !== "right-sun";
}

function placeLabel(
  lat: number,
  lon: number,
  fallback: string,
  origin?: Place,
  destination?: Place,
  fraction = 0.5,
): string {
  if (origin && fraction <= 0.04) return origin.city;
  if (destination && fraction >= 0.96) return destination.city;
  if (origin && haversineKm({ lat, lon }, origin) < 28) return origin.city;
  if (destination && haversineKm({ lat, lon }, destination) < 28) return destination.city;
  const near = nearestPlace(lat, lon);
  if (!near) return fallback;
  return near.city;
}

export function sampleAt(
  path: SampledPath,
  departureUtc: Date,
  durationMin: number,
  minutes: number,
  fallbackLabel: string,
  origin?: Place,
  destination?: Place,
): JourneySample {
  const clamped = Math.min(durationMin, Math.max(0, minutes));
  const fraction = durationMin <= 0 ? 0 : clamped / durationMin;
  const point = pointAlongPath(path, fraction);
  const heading = headingAlongPath(path, fraction);
  const utc = new Date(departureUtc.getTime() + clamped * 60000);
  const sun = solarPosition(utc, point.lat, point.lon);
  const relative = relativeAzimuth(sun.azimuth, heading);
  const classified = classifySun(sun.elevation, relative);
  return {
    minutes: clamped,
    utc,
    lat: point.lat,
    lon: point.lon,
    heading,
    elevation: sun.elevation,
    apparentElevation: sun.apparentElevation,
    azimuth: sun.azimuth,
    relativeAzimuth: relative,
    klass: classified.klass,
    sunSide: classified.sunSide,
    glare: classified.glare,
    leftShaded: sideShaded(classified.klass, "left"),
    rightShaded: sideShaded(classified.klass, "right"),
    placeLabel: placeLabel(point.lat, point.lon, fallbackLabel, origin, destination, fraction),
  };
}

function findHorizonCrossing(
  path: SampledPath,
  departureUtc: Date,
  durationMin: number,
  startMin: number,
  endMin: number,
  rising: boolean,
): number | null {
  let lo = startMin;
  let hi = endMin;
  for (let i = 0; i < 18; i += 1) {
    const mid = (lo + hi) / 2;
    const sample = sampleAt(path, departureUtc, durationMin, mid, "");
    const up = sample.elevation >= HORIZON_ELEVATION;
    if (rising ? up : !up) hi = mid;
    else lo = mid;
  }
  const at = (lo + hi) / 2;
  if (at <= 0.4 || at >= durationMin - 0.4) return null;
  return at;
}

function windowName(mode: TravelMode, side: WindowSide): string {
  if (mode === "flight") return side === "left" ? "Window A (Left)" : "Window F (Right)";
  return side === "left" ? "LEFT Window" : "RIGHT Window";
}

function buildVerdict(
  mode: TravelMode,
  priority: Priority,
  leftShadePct: number,
  rightShadePct: number,
  events: SunEvent[],
  samples: JourneySample[],
): Verdict {
  const nightish = samples.every((sample) => sample.klass === "night" || sample.klass === "twilight");
  if (nightish) {
    return {
      side: "either",
      headline: "Either window — night journey",
      detail: "The sun stays below the horizon for this trip, so both sides stay shaded.",
      shadePct: 100,
    };
  }

  if (priority === "views") {
    const viewEvent = events.find((event) => event.side === "left" || event.side === "right") ?? events[0];
    if (viewEvent && (viewEvent.side === "left" || viewEvent.side === "right")) {
      const side = viewEvent.side;
      const shade = side === "left" ? leftShadePct : rightShadePct;
      const noun = viewEvent.kind === "sunrise" ? "Sunrise" : "Sunset";
      return {
        side,
        headline: `Pick ${windowName(mode, side)} — Catch ${noun} at ${viewEvent.timeLabel}`,
        detail: `${noun} sits on the ${side} side near ${viewEvent.placeLabel}.`,
        shadePct: shade,
      };
    }

    let leftView = 0;
    let rightView = 0;
    for (const sample of samples) {
      if (sample.klass === "left-sun" && sample.elevation < 35) leftView += sample.glare;
      if (sample.klass === "right-sun" && sample.elevation < 35) rightView += sample.glare;
    }
    if (leftView === 0 && rightView === 0) {
      const side: WindowSide = leftShadePct <= rightShadePct ? "left" : "right";
      return {
        side,
        headline: `Pick ${windowName(mode, side)} — brighter side`,
        detail: "No sunrise or sunset falls inside this trip. This side sees more of the sun.",
        shadePct: side === "left" ? leftShadePct : rightShadePct,
      };
    }
    const side: WindowSide = leftView >= rightView ? "left" : "right";
    return {
      side,
      headline: `Pick ${windowName(mode, side)} — best sun views`,
      detail: "Low sun spends more of this trip on this side of the cabin.",
      shadePct: side === "left" ? leftShadePct : rightShadePct,
    };
  }

  const gap = Math.abs(leftShadePct - rightShadePct);
  if (gap < 4) {
    const cooler: WindowSide = leftShadePct >= rightShadePct ? "left" : "right";
    return {
      side: cooler,
      headline: `Either side is close — ${windowName(mode, cooler)} is slightly cooler`,
      detail: `Left shade ${Math.round(leftShadePct)}% · Right shade ${Math.round(rightShadePct)}%.`,
      shadePct: Math.max(leftShadePct, rightShadePct),
    };
  }
  const side: WindowSide = leftShadePct > rightShadePct ? "left" : "right";
  const shade = side === "left" ? leftShadePct : rightShadePct;
  return {
    side,
    headline: `Pick ${windowName(mode, side)} — ${Math.round(shade)}% Shade`,
    detail:
      side === "left"
        ? "The right windows take more of the direct sun on this run."
        : "The left windows take more of the direct sun on this run.",
    shadePct: shade,
  };
}

export function analyzeJourney(input: JourneyInput): JourneyResult {
  const durationMin = Math.min(1800, Math.max(15, input.durationMin));
  const path = buildJourneyPath(input.origin, input.destination, input.mode);
  const displayTz = input.origin.tz;
  const samples: JourneySample[] = [];
  const steps = Math.max(1, Math.ceil(durationMin / SAMPLE_STEP_MIN));
  for (let i = 0; i <= steps; i += 1) {
    const minutes = Math.min(durationMin, (i * durationMin) / steps);
    samples.push(
      sampleAt(path, input.departureUtc, durationMin, minutes, input.origin.city, input.origin, input.destination),
    );
  }

  let leftShade = 0;
  let rightShade = 0;
  let leftHarsh = 0;
  let rightHarsh = 0;
  let total = 0;
  for (let i = 0; i < samples.length - 1; i += 1) {
    const start = samples[i];
    const end = samples[i + 1];
    const dt = end.minutes - start.minutes;
    const mid = sampleAt(
      path,
      input.departureUtc,
      durationMin,
      (start.minutes + end.minutes) / 2,
      input.origin.city,
      input.origin,
      input.destination,
    );
    total += dt;
    if (mid.leftShaded) leftShade += dt;
    if (mid.rightShaded) rightShade += dt;
    if (mid.klass === "left-sun" && mid.elevation > 0 && mid.elevation < HARSH_ELEVATION) leftHarsh += dt;
    if (mid.klass === "right-sun" && mid.elevation > 0 && mid.elevation < HARSH_ELEVATION) rightHarsh += dt;
  }

  const leftShadePct = total === 0 ? 100 : (leftShade / total) * 100;
  const rightShadePct = total === 0 ? 100 : (rightShade / total) * 100;

  const events: SunEvent[] = [];
  for (let i = 0; i < samples.length - 1; i += 1) {
    const a = samples[i];
    const b = samples[i + 1];
    const aUp = a.elevation >= HORIZON_ELEVATION;
    const bUp = b.elevation >= HORIZON_ELEVATION;
    if (aUp === bUp) continue;
    const rising = !aUp && bUp;
    const at = findHorizonCrossing(path, input.departureUtc, durationMin, a.minutes, b.minutes, rising);
    if (at == null) continue;
    const hit = sampleAt(path, input.departureUtc, durationMin, at, input.origin.city, input.origin, input.destination);
    const justAfter = sampleAt(
      path,
      input.departureUtc,
      durationMin,
      Math.min(durationMin, at + (rising ? 8 : -8)),
      input.origin.city,
      input.origin,
      input.destination,
    );
    const side = justAfter.sunSide === "none" ? hit.sunSide : justAfter.sunSide;
    events.push({
      kind: rising ? "sunrise" : "sunset",
      utc: hit.utc,
      minutes: at,
      lat: hit.lat,
      lon: hit.lon,
      side,
      placeLabel: hit.placeLabel,
      timeLabel: formatClock(hit.utc, displayTz),
    });
  }

  const verdict = buildVerdict(input.mode, input.priority, leftShadePct, rightShadePct, events, samples);

  return {
    mode: input.mode,
    origin: input.origin,
    destination: input.destination,
    departureUtc: input.departureUtc,
    durationMin,
    distanceKm: path.totalKm || haversineKm(input.origin, input.destination),
    samples,
    leftShadePct,
    rightShadePct,
    leftHarshMin: leftHarsh,
    rightHarshMin: rightHarsh,
    events,
    verdict,
    path,
    displayTz,
  };
}

export function summaryText(result: JourneyResult, priority: Priority): string {
  const eventLine = result.events
    .map((event) => {
      const side =
        event.side === "left" || event.side === "right" ? `${event.side} window` : event.side;
      return `${event.kind === "sunrise" ? "Sunrise" : "Sunset"} ${event.timeLabel} · ${side} · near ${event.placeLabel}`;
    })
    .join("\n");
  return [
    `SunSeat: ${result.origin.city} → ${result.destination.city} · ${result.mode}`,
    `Depart ${formatClock(result.departureUtc, result.displayTz)} · ${Math.round(result.durationMin)} min`,
    result.verdict.headline,
    `Left shade ${Math.round(result.leftShadePct)}% · Right shade ${Math.round(result.rightShadePct)}%`,
    `Harsh sun: Left ${Math.round(result.leftHarshMin)} min · Right ${Math.round(result.rightHarshMin)} min`,
    eventLine,
    priority === "shade" ? "Priority: max shade" : "Priority: sunrise / sunset views",
    "SunSeat — A Shenick Jain Product · Free forever",
  ]
    .filter(Boolean)
    .join("\n");
}
