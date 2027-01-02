import { sampleAt, type JourneyResult, type SunEvent } from "./journey";
import { nearestPlace } from "./places";
import { photographyWindows, scenicOpportunities, type PhotoWindow, type ScenicOpportunity } from "./scenic";
import { horizonElevationForAltitude } from "./solar";
import { formatClock, formatDateLabel, isoDateInZone, zoneAbbreviation } from "./time";
import type { SunSide } from "./types";
import { buildReminderCalendar, calendarFileName, type CalendarMoment, REMINDER_LEAD_MIN } from "./ics";

export const GOLDEN_HOUR_MAX_ELEVATION = 6;
export const SOLAR_SOURCE =
  "NOAA solar-position equations, sampled along the interpolated route on this device. Not a weather forecast.";
export const SCENIC_SOURCE =
  "Scenic stretches use SunSeat’s stored corridor coordinates. Views are potential, not guaranteed.";

export type GoldenHourKind = "sunrise" | "sunset" | "golden-hour" | "blue-hour" | "scenic";

export interface GoldenHourItem {
  id: string;
  kind: GoldenHourKind;
  startUtc: Date;
  endUtc: Date;
  startMin: number;
  endMin: number;
  startLabel: string;
  endLabel: string;
  dateLabel: string;
  originTz: string;
  originTzAbbr: string;
  localTz: string;
  localTzAbbr: string;
  localStartLabel: string;
  localEndLabel: string;
  localDiffers: boolean;
  placeLabel: string;
  side: SunSide | "both" | "either";
  lat: number;
  lon: number;
  remindable: boolean;
  scenicName?: string;
  scenicNote?: string;
  scenicConfidence?: ScenicOpportunity["confidence"];
}

export interface GoldenHourTimeline {
  items: GoldenHourItem[];
  sunEvents: GoldenHourItem[];
  goldenHours: GoldenHourItem[];
  scenic: GoldenHourItem[];
  recommendedSide: JourneyResult["verdict"]["side"];
  recommendedHeadline: string;
  computedAtUtc: Date;
  solarSource: string;
  scenicSource: string;
  reminderLeadMin: number;
}

function localZoneFor(lat: number, lon: number, fallbackTz: string): string {
  return nearestPlace(lat, lon)?.tz ?? fallbackTz;
}

function clockPair(startUtc: Date, endUtc: Date, tz: string): { start: string; end: string } {
  return { start: formatClock(startUtc, tz), end: formatClock(endUtc, tz) };
}

function samplePlace(result: JourneyResult, minutes: number) {
  return sampleAt(
    result.path,
    result.departureUtc,
    result.durationMin,
    minutes,
    result.origin.city,
    result.origin,
    result.destination,
    result.cruiseAltitudeM,
  );
}

function elevationAt(result: JourneyResult, minutes: number): number {
  return samplePlace(result, minutes).elevation;
}

function findElevationCrossing(
  result: JourneyResult,
  startMin: number,
  endMin: number,
  target: number,
  rising: boolean,
): number | null {
  if (endMin <= startMin) return null;
  const startEl = elevationAt(result, startMin);
  const endEl = elevationAt(result, endMin);
  const startAbove = startEl >= target;
  const endAbove = endEl >= target;
  if (startAbove === endAbove) return null;
  if (rising && startAbove) return null;
  if (!rising && !startAbove) return null;
  let lo = startMin;
  let hi = endMin;
  for (let i = 0; i < 18; i += 1) {
    const mid = (lo + hi) / 2;
    const up = elevationAt(result, mid) >= target;
    if (rising ? up : !up) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

function itemFromTimes(
  result: JourneyResult,
  partial: {
    id: string;
    kind: GoldenHourKind;
    startMin: number;
    endMin: number;
    placeLabel: string;
    side: GoldenHourItem["side"];
    lat: number;
    lon: number;
    remindable: boolean;
    scenicName?: string;
    scenicNote?: string;
    scenicConfidence?: ScenicOpportunity["confidence"];
  },
): GoldenHourItem {
  const startUtc = new Date(result.departureUtc.getTime() + partial.startMin * 60000);
  const endUtc = new Date(result.departureUtc.getTime() + partial.endMin * 60000);
  const origin = clockPair(startUtc, endUtc, result.displayTz);
  const localTz = localZoneFor(partial.lat, partial.lon, result.displayTz);
  const local = clockPair(startUtc, endUtc, localTz);
  return {
    id: partial.id,
    kind: partial.kind,
    startUtc,
    endUtc,
    startMin: partial.startMin,
    endMin: partial.endMin,
    startLabel: origin.start,
    endLabel: origin.end,
    dateLabel: formatDateLabel(startUtc, result.displayTz),
    originTz: result.displayTz,
    originTzAbbr: zoneAbbreviation(startUtc, result.displayTz),
    localTz,
    localTzAbbr: zoneAbbreviation(startUtc, localTz),
    localStartLabel: local.start,
    localEndLabel: local.end,
    localDiffers: localTz !== result.displayTz,
    placeLabel: partial.placeLabel,
    side: partial.side,
    lat: partial.lat,
    lon: partial.lon,
    remindable: partial.remindable,
    scenicName: partial.scenicName,
    scenicNote: partial.scenicNote,
    scenicConfidence: partial.scenicConfidence,
  };
}

function sunEventItem(result: JourneyResult, event: SunEvent): GoldenHourItem {
  return itemFromTimes(result, {
    id: `${event.kind}-${event.minutes.toFixed(3)}`,
    kind: event.kind,
    startMin: event.minutes,
    endMin: event.minutes,
    placeLabel: event.placeLabel,
    side: event.side,
    lat: event.lat,
    lon: event.lon,
    remindable: true,
  });
}

function refinePhotoWindow(result: JourneyResult, window: PhotoWindow): { startMin: number; endMin: number } {
  const horizon = horizonElevationForAltitude(result.cruiseAltitudeM);
  const samples = result.samples;
  if (samples.length < 2) return { startMin: window.startMin, endMin: window.endMin };

  let startMin = window.startMin;
  let endMin = window.endMin;
  const startIndex = Math.max(
    0,
    samples.findIndex((sample) => sample.minutes >= window.startMin) - 1,
  );
  const endIndex = Math.min(
    samples.length - 1,
    Math.max(0, samples.findIndex((sample) => sample.minutes >= window.endMin)),
  );

  if (window.kind === "golden-hour") {
    const before = samples[startIndex];
    const atStart = samples[Math.min(samples.length - 1, startIndex + 1)];
    if (before && atStart) {
      const rising = atStart.elevation >= before.elevation;
      const crossed = findElevationCrossing(
        result,
        before.minutes,
        atStart.minutes,
        rising ? horizon : GOLDEN_HOUR_MAX_ELEVATION,
        rising,
      );
      if (crossed != null) startMin = crossed;
    }
    const atEnd = samples[Math.max(0, endIndex - 1)] ?? samples[endIndex];
    const after = samples[endIndex];
    if (atEnd && after && after.minutes > atEnd.minutes) {
      const rising = after.elevation >= atEnd.elevation;
      const crossed = findElevationCrossing(
        result,
        atEnd.minutes,
        after.minutes,
        rising ? GOLDEN_HOUR_MAX_ELEVATION : horizon,
        rising,
      );
      if (crossed != null) endMin = crossed;
    }
  } else if (window.kind === "blue-hour") {
    const before = samples[startIndex];
    const atStart = samples[Math.min(samples.length - 1, startIndex + 1)];
    if (before && atStart) {
      const rising = atStart.elevation >= before.elevation;
      const crossed = findElevationCrossing(
        result,
        before.minutes,
        atStart.minutes,
        rising ? -6 : horizon,
        rising,
      );
      if (crossed != null) startMin = crossed;
    }
  }

  return {
    startMin: Math.max(0, Math.min(result.durationMin, startMin)),
    endMin: Math.max(0, Math.min(result.durationMin, Math.max(startMin, endMin))),
  };
}

function photoItem(result: JourneyResult, window: PhotoWindow): GoldenHourItem | null {
  if (window.kind !== "golden-hour" && window.kind !== "blue-hour") return null;
  const refined = refinePhotoWindow(result, window);
  const mid = (refined.startMin + refined.endMin) / 2;
  const hit = samplePlace(result, mid);
  return itemFromTimes(result, {
    id: window.id,
    kind: window.kind,
    startMin: refined.startMin,
    endMin: refined.endMin,
    placeLabel: hit.placeLabel,
    side: window.side === "either" ? hit.sunSide : window.side,
    lat: hit.lat,
    lon: hit.lon,
    remindable: window.kind === "golden-hour",
  });
}

function scenicItem(result: JourneyResult, scenic: ScenicOpportunity): GoldenHourItem {
  const mid = (scenic.startMin + scenic.endMin) / 2;
  const hit = samplePlace(result, mid);
  return itemFromTimes(result, {
    id: `scenic-${scenic.id}`,
    kind: "scenic",
    startMin: scenic.startMin,
    endMin: scenic.endMin,
    placeLabel: hit.placeLabel,
    side: scenic.side,
    lat: hit.lat,
    lon: hit.lon,
    remindable: false,
    scenicName: scenic.name,
    scenicNote: scenic.note,
    scenicConfidence: scenic.confidence,
  });
}

export function buildGoldenHourTimeline(result: JourneyResult, computedAtUtc = new Date()): GoldenHourTimeline {
  const sunEvents = result.events.map((event) => sunEventItem(result, event));
  const photos = photographyWindows(result)
    .map((window) => photoItem(result, window))
    .filter((item): item is GoldenHourItem => item != null);
  const goldenHours = photos.filter((item) => item.kind === "golden-hour" || item.kind === "blue-hour");
  const scenic = scenicOpportunities(result).map((item) => scenicItem(result, item));
  const items = [...sunEvents, ...goldenHours, ...scenic].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  return {
    items,
    sunEvents,
    goldenHours,
    scenic,
    recommendedSide: result.verdict.side,
    recommendedHeadline: result.verdict.headline,
    computedAtUtc,
    solarSource: SOLAR_SOURCE,
    scenicSource: SCENIC_SOURCE,
    reminderLeadMin: REMINDER_LEAD_MIN,
  };
}

function sideText(side: GoldenHourItem["side"]): string {
  if (side === "left" || side === "right") return `${side} window`;
  if (side === "both") return "either window, depending on the curve";
  if (side === "ahead" || side === "behind") return `sun ${side}`;
  if (side === "either") return "either window";
  return "side unclear from heading";
}

function kindTitle(kind: GoldenHourKind, scenicName?: string): string {
  if (kind === "sunrise") return "Sunrise";
  if (kind === "sunset") return "Sunset";
  if (kind === "golden-hour") return "Golden hour";
  if (kind === "blue-hour") return "Blue hour";
  return scenicName ?? "Scenic stretch";
}

export function goldenHourSummaryText(result: JourneyResult, timeline: GoldenHourTimeline, shareUrl: string): string {
  const lines = [
    "SunSeat Golden-hour moments",
    `${result.origin.city} → ${result.destination.city} · ${result.mode}`,
    `Depart ${formatClock(result.departureUtc, result.displayTz)} ${zoneAbbreviation(result.departureUtc, result.displayTz)} · ${formatDateLabel(result.departureUtc, result.displayTz)} · ${Math.round(result.durationMin)} min`,
    result.verdict.headline,
    "",
  ];
  if (timeline.sunEvents.length === 0) {
    lines.push("No sunrise or sunset falls inside this journey.");
  } else {
    for (const item of timeline.sunEvents) {
      const local = item.localDiffers ? ` · ${item.localStartLabel} ${item.localTzAbbr} at the route` : "";
      lines.push(
        `${kindTitle(item.kind)} ${item.startLabel} ${item.originTzAbbr}${local} · ${item.dateLabel} · ${sideText(item.side)} · near ${item.placeLabel}`,
      );
    }
  }
  if (timeline.goldenHours.length > 0) {
    lines.push("");
    for (const item of timeline.goldenHours) {
      lines.push(
        `${kindTitle(item.kind)} ${item.startLabel}–${item.endLabel} ${item.originTzAbbr} · ${sideText(item.side)} · near ${item.placeLabel}`,
      );
    }
  }
  if (timeline.scenic.length > 0) {
    lines.push("");
    for (const item of timeline.scenic) {
      lines.push(
        `${item.scenicName}: ${item.startLabel}–${item.endLabel} ${item.originTzAbbr} · ${sideText(item.side)} · potential view`,
      );
    }
  } else {
    lines.push("");
    lines.push("No stored scenic corridor for this route.");
  }
  lines.push("");
  lines.push(`Computed on this device at ${timeline.computedAtUtc.toISOString()}.`);
  lines.push(timeline.solarSource);
  lines.push(timeline.scenicSource);
  lines.push(shareUrl);
  lines.push("SunSeat — A Shenick Jain Product · Free forever");
  return lines.join("\n");
}

export function reminderMoments(result: JourneyResult, timeline: GoldenHourTimeline): CalendarMoment[] {
  return timeline.items
    .filter((item) => item.remindable)
    .map((item) => {
      const title = kindTitle(item.kind, item.scenicName);
      const when =
        item.startMin === item.endMin
          ? `${item.startLabel} ${item.originTzAbbr}`
          : `${item.startLabel}–${item.endLabel} ${item.originTzAbbr}`;
      const local = item.localDiffers ? ` Local time at the route: ${item.localStartLabel} ${item.localTzAbbr}.` : "";
      return {
        uid: `${item.id}-${isoDateInZone(item.startUtc, "UTC")}@getsunseat.pages.dev`,
        startUtc: item.startUtc,
        endUtc: item.endMin > item.startMin ? item.endUtc : new Date(item.startUtc.getTime() + 10 * 60000),
        summary: `${title} · ${sideText(item.side)} · ${result.origin.city} → ${result.destination.city}`,
        description: `${title} at ${when} near ${item.placeLabel}.${local} ${result.verdict.headline}. ${SOLAR_SOURCE}`,
        location: `Near ${item.placeLabel}`,
        alarmDescription: `${title} in ${REMINDER_LEAD_MIN} minutes — ${sideText(item.side)}, near ${item.placeLabel}`,
      };
    });
}

export function goldenHourCalendar(result: JourneyResult, timeline: GoldenHourTimeline, stampUtc = new Date()): string {
  return buildReminderCalendar(reminderMoments(result, timeline), {
    calendarName: `SunSeat · ${result.origin.city} → ${result.destination.city}`,
    stampUtc,
    leadMin: timeline.reminderLeadMin,
  });
}

export function goldenHourCalendarName(result: JourneyResult): string {
  return calendarFileName(result.origin.city, result.destination.city, isoDateInZone(result.departureUtc, result.displayTz));
}
