import { resolveRouteGeometry, type RouteConfidence, type RouteSource } from "./corridors";
import {
  angleDelta,
  buildPath,
  haversineKm,
  headingAlongPath,
  pointAlongPath,
  type SampledPath,
} from "./geo";
import { nearestPlace } from "./places";
import {
  CIVIL_TWILIGHT_ELEVATION,
  HORIZON_ELEVATION,
  horizonDipDegrees,
  horizonElevationForAltitude,
  isSunUp,
  solarPosition,
} from "./solar";
import { formatClock } from "./time";
import type { Place, Priority, SunSide, TravelMode, Waypoint, WindowSide } from "./types";

export type SegmentClass = "left-sun" | "right-sun" | "overhead" | "night" | "ahead" | "behind" | "twilight";

export const DEFAULT_CRUISE_ALTITUDE_M = 11_000;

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
  daylightMin: number;
  nighttimeMin: number;
  twilightMin: number;
  leftDirectSunMin: number;
  rightDirectSunMin: number;
  events: SunEvent[];
  verdict: Verdict;
  path: SampledPath;
  displayTz: string;
  routeSource: RouteSource;
  routeConfidence: RouteConfidence;
  routeLabel: string;
  routeNotes: string[];
  cruiseAltitudeM: number;
  altitudeNote: string | null;
  via?: Waypoint[];
}

export interface JourneyInput {
  mode: TravelMode;
  origin: Place;
  destination: Place;
  departureUtc: Date;
  durationMin: number;
  priority: Priority;
  cruiseAltitudeM?: number;
  /** Train only: real intermediate halts between boarding and alighting. */
  via?: Waypoint[];
}

const SAMPLE_STEP_MIN = 5;
const OVERHEAD_ELEVATION = 62;
const HARSH_ELEVATION = 28;

export function estimateDurationMin(distanceKm: number, mode: TravelMode): number {
  let hours: number;
  if (mode === "flight") {
    hours = Math.max(0.75, distanceKm / 780 + 0.55);
  } else if (mode === "train") {
    // Smooth speed curve — tier jumps made longer routes estimate shorter.
    const speed = 40 + 20 * (1 - Math.exp(-distanceKm / 350));
    hours = Math.max(0.75, distanceKm / speed);
  } else {
    const speed = 36 + 16 * (1 - Math.exp(-distanceKm / 300));
    hours = Math.max(0.6, distanceKm / speed);
  }
  return Math.max(30, Math.round((hours * 60) / 15) * 15);
}

export function routeDistanceKm(origin: Place, destination: Place, mode: TravelMode, via?: Waypoint[]): number {
  return buildJourneyPath(origin, destination, mode, via).totalKm;
}

export function buildJourneyPath(origin: Place, destination: Place, mode: TravelMode, via?: Waypoint[]): SampledPath {
  const geometry = resolveRouteGeometry(origin, destination, mode, via);
  const waypoints: Waypoint[] = [
    { lat: origin.lat, lon: origin.lon, label: origin.city },
    ...geometry.waypoints,
    { lat: destination.lat, lon: destination.lon, label: destination.city },
  ];
  return buildPath(waypoints);
}

export function relativeAzimuth(sunAzimuth: number, heading: number): number {
  return angleDelta(heading, sunAzimuth);
}

export function classifySun(
  elevation: number,
  relative: number,
  horizonElevation = HORIZON_ELEVATION,
): {
  klass: SegmentClass;
  sunSide: SunSide;
  glare: number;
} {
  if (elevation < CIVIL_TWILIGHT_ELEVATION) {
    return { klass: "night", sunSide: "none", glare: 0 };
  }
  if (!isSunUp(elevation, horizonElevation)) {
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
  // Far from every known place (e.g. mid-sea): say so instead of naming
  // the origin city hundreds of km away.
  if (!near) return fraction <= 0.04 || fraction >= 0.96 ? fallback : "En route";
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
  altitudeM = 0,
): JourneySample {
  const clamped = Math.min(durationMin, Math.max(0, minutes));
  const fraction = durationMin <= 0 ? 0 : clamped / durationMin;
  const point = pointAlongPath(path, fraction);
  const heading = headingAlongPath(path, fraction);
  const utc = new Date(departureUtc.getTime() + clamped * 60000);
  const sun = solarPosition(utc, point.lat, point.lon);
  const relative = relativeAzimuth(sun.azimuth, heading);
  const horizon = horizonElevationForAltitude(altitudeM);
  const classified = classifySun(sun.elevation, relative, horizon);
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
  altitudeM: number,
): number | null {
  const horizon = horizonElevationForAltitude(altitudeM);
  let lo = startMin;
  let hi = endMin;
  for (let i = 0; i < 18; i += 1) {
    const mid = (lo + hi) / 2;
    const sample = sampleAt(path, departureUtc, durationMin, mid, "", undefined, undefined, altitudeM);
    const up = sample.elevation >= horizon;
    if (rising ? up : !up) hi = mid;
    else lo = mid;
  }
  const at = (lo + hi) / 2;
  if (at <= 0.4 || at >= durationMin - 0.4) return null;
  return at;
}

function windowName(mode: TravelMode, side: WindowSide): string {
  if (mode === "flight") return side === "left" ? "Left window (A on most aircraft)" : "Right window (letter varies by aircraft)";
  return side === "left" ? "LEFT Window" : "RIGHT Window";
}

function shadePhrase(pct: number): string {
  return `${Math.round(pct)}% estimated shade from direct sunlight`;
}

function buildVerdict(
  mode: TravelMode,
  priority: Priority,
  leftShadePct: number,
  rightShadePct: number,
  events: SunEvent[],
  samples: JourneySample[],
  daylightMin: number,
): Verdict {
  const nightish = samples.every((sample) => sample.klass === "night" || sample.klass === "twilight");
  if (nightish || daylightMin < 1) {
    return {
      side: "either",
      headline: "Night journey — no direct sunlight",
      detail: "The sun stays below the horizon for this trip. Nighttime is reported separately from daytime shade.",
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
      detail: `Left ${shadePhrase(leftShadePct)} · Right ${shadePhrase(rightShadePct)}.`,
      shadePct: Math.max(leftShadePct, rightShadePct),
    };
  }
  const side: WindowSide = leftShadePct > rightShadePct ? "left" : "right";
  const shade = side === "left" ? leftShadePct : rightShadePct;
  return {
    side,
    headline: `Pick ${windowName(mode, side)} — ${shadePhrase(shade)}`,
    detail:
      side === "left"
        ? "The right windows take more of the direct sun on this run."
        : "The left windows take more of the direct sun on this run.",
    shadePct: shade,
  };
}

export function analyzeJourney(input: JourneyInput): JourneyResult {
  const durationMin = Math.min(4320, Math.max(15, input.durationMin));
  const geometry = resolveRouteGeometry(input.origin, input.destination, input.mode, input.via);
  const path = buildJourneyPath(input.origin, input.destination, input.mode, input.via);
  const displayTz = input.origin.tz;
  const cruiseAltitudeM =
    input.mode === "flight" ? Math.max(0, input.cruiseAltitudeM ?? DEFAULT_CRUISE_ALTITUDE_M) : 0;
  const samples: JourneySample[] = [];
  const steps = Math.max(1, Math.ceil(durationMin / SAMPLE_STEP_MIN));
  for (let i = 0; i <= steps; i += 1) {
    const minutes = Math.min(durationMin, (i * durationMin) / steps);
    samples.push(
      sampleAt(
        path,
        input.departureUtc,
        durationMin,
        minutes,
        input.origin.city,
        input.origin,
        input.destination,
        cruiseAltitudeM,
      ),
    );
  }

  let leftShade = 0;
  let rightShade = 0;
  let leftHarsh = 0;
  let rightHarsh = 0;
  let daylight = 0;
  let nighttime = 0;
  let twilight = 0;
  let leftDirect = 0;
  let rightDirect = 0;
  let total = 0;
  const horizon = horizonElevationForAltitude(cruiseAltitudeM);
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
      cruiseAltitudeM,
    );
    total += dt;
    if (mid.elevation >= horizon) {
      if (mid.leftShaded) leftShade += dt;
      if (mid.rightShaded) rightShade += dt;
    }
    if (mid.klass === "left-sun" && mid.elevation > 0 && mid.elevation < HARSH_ELEVATION) leftHarsh += dt;
    if (mid.klass === "right-sun" && mid.elevation > 0 && mid.elevation < HARSH_ELEVATION) rightHarsh += dt;
    if (mid.klass === "left-sun") leftDirect += dt;
    if (mid.klass === "right-sun") rightDirect += dt;
    if (mid.elevation >= horizon) daylight += dt;
    else if (mid.elevation >= CIVIL_TWILIGHT_ELEVATION) twilight += dt;
    else nighttime += dt;
  }

  // Shade % is of daylight only — night must not inflate it.
  const leftShadePct = daylight === 0 ? 100 : (leftShade / daylight) * 100;
  const rightShadePct = daylight === 0 ? 100 : (rightShade / daylight) * 100;

  const events: SunEvent[] = [];
  for (let i = 0; i < samples.length - 1; i += 1) {
    const a = samples[i];
    const b = samples[i + 1];
    const aUp = a.elevation >= horizon;
    const bUp = b.elevation >= horizon;
    if (aUp === bUp) continue;
    const rising = !aUp && bUp;
    const at = findHorizonCrossing(
      path,
      input.departureUtc,
      durationMin,
      a.minutes,
      b.minutes,
      rising,
      cruiseAltitudeM,
    );
    if (at == null) continue;
    const hit = sampleAt(
      path,
      input.departureUtc,
      durationMin,
      at,
      input.origin.city,
      input.origin,
      input.destination,
      cruiseAltitudeM,
    );
    const justAfter = sampleAt(
      path,
      input.departureUtc,
      durationMin,
      Math.min(durationMin, at + (rising ? 2 : -2)),
      input.origin.city,
      input.origin,
      input.destination,
      cruiseAltitudeM,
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

  const verdict = buildVerdict(input.mode, input.priority, leftShadePct, rightShadePct, events, samples, daylight);
  const dip = horizonDipDegrees(cruiseAltitudeM);
  const altitudeNote =
    input.mode === "flight"
      ? `Estimated cruise-altitude effect: at about ${Math.round(cruiseAltitudeM / 1000)} km the horizon dips by ${dip.toFixed(1)}°, so sunrise can appear earlier and sunset later than at sea level.`
      : null;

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
    daylightMin: daylight,
    nighttimeMin: nighttime,
    twilightMin: twilight,
    leftDirectSunMin: leftDirect,
    rightDirectSunMin: rightDirect,
    events,
    verdict,
    path,
    displayTz,
    routeSource: geometry.source,
    routeConfidence: geometry.confidence,
    routeLabel: geometry.label,
    routeNotes: geometry.notes,
    cruiseAltitudeM,
    altitudeNote,
    via: geometry.source === "timetable-halts" ? input.via : undefined,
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
    `Left ${shadePhrase(result.leftShadePct)} · Right ${shadePhrase(result.rightShadePct)}`,
    `Daylight ${Math.round(result.daylightMin)} min · Night ${Math.round(result.nighttimeMin)} min · Direct sun L ${Math.round(result.leftDirectSunMin)} / R ${Math.round(result.rightDirectSunMin)} min`,
    `Harsh sun: Left ${Math.round(result.leftHarshMin)} min · Right ${Math.round(result.rightHarshMin)} min`,
    result.routeLabel,
    eventLine,
    priority === "shade" ? "Priority: max shade" : "Priority: sunrise / sunset views",
    "SunSeat — A Shenick Jain Product · Free forever",
  ]
    .filter(Boolean)
    .join("\n");
}
