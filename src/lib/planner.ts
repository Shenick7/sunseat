import { analyzeJourney, type JourneyResult } from "./journey";
import { isRealIsoDate, parseIsoDate, zonedTimeToUtc } from "./time";
import type { Place, Priority, TravelMode, Waypoint } from "./types";

export const DEFAULT_COMPARE_TIMES = ["06:00", "08:00", "12:00", "16:00", "20:00"];

export interface DepartureSlot {
  time: string;
  result: JourneyResult;
  recommended: boolean;
}

export interface ReturnPlan {
  outbound: JourneyResult;
  inbound: JourneyResult;
}

export interface LegInput {
  mode: TravelMode;
  origin: Place;
  destination: Place;
  date: string;
  time: string;
  durationMin: number;
}

export function departureUtcFromLocal(date: string, time: string, timeZone: string): Date | null {
  const { year, month, day } = parseIsoDate(date);
  const [hour, minute] = time.split(":").map(Number);
  if (!isRealIsoDate(date) || Number.isNaN(hour) || Number.isNaN(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return zonedTimeToUtc(year, month, day, hour, minute || 0, timeZone);
}

export function compareDepartureTimes(options: {
  mode: TravelMode;
  origin: Place;
  destination: Place;
  date: string;
  durationMin: number;
  priority: Priority;
  times?: string[];
  /** Train timetable halts, kept so every compared slot uses the same line. */
  via?: Waypoint[];
}): DepartureSlot[] {
  const times = options.times?.length ? options.times : DEFAULT_COMPARE_TIMES;
  const slots: DepartureSlot[] = [];
  for (const time of times) {
    const departureUtc = departureUtcFromLocal(options.date, time, options.origin.tz);
    if (!departureUtc) continue;
    const result = analyzeJourney({
      mode: options.mode,
      origin: options.origin,
      destination: options.destination,
      departureUtc,
      durationMin: options.durationMin,
      priority: options.priority,
      via: options.via,
    });
    slots.push({ time, result, recommended: false });
  }
  if (slots.length === 0) return slots;

  const anyDaylight = slots.some((slot) => slot.result.daylightMin >= 1);
  const scored = slots.map((slot) => {
    const leftScore = slot.result.leftShadePct - slot.result.leftHarshMin * 0.15;
    const rightScore = slot.result.rightShadePct - slot.result.rightHarshMin * 0.15;
    const shade = Math.max(leftScore, rightScore);
    // A fully-night slot is 100% "shade" but recommends travelling in the
    // dark; never recommend it while a daylight slot exists.
    const nightPenalty = anyDaylight && slot.result.daylightMin < 1 ? 60 : 0;
    const viewBonus =
      options.priority === "views"
        ? slot.result.events.length * 6 + Math.min(slot.result.daylightMin, 240) / 24
        : 0;
    return { slot, score: shade - nightPenalty + viewBonus };
  });
  scored.sort((a, b) => b.score - a.score);
  const bestTime = scored[0]?.slot.time;
  return slots.map((slot) => ({ ...slot, recommended: slot.time === bestTime }));
}

export function applyDelayMinutes(time: string, delayMin: number): string {
  const [hour, minute] = time.split(":").map(Number);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return time;
  const total = ((hour * 60 + minute + Math.round(delayMin)) % 1440 + 1440) % 1440;
  const nextHour = Math.floor(total / 60);
  const nextMinute = total % 60;
  return `${String(nextHour).padStart(2, "0")}:${String(nextMinute).padStart(2, "0")}`;
}

/** Delay that also advances the date when it crosses midnight. */
export function applyDelayToDateTime(dateIso: string, time: string, delayMin: number): { date: string; time: string } {
  const [y, mo, d] = dateIso.split("-").map(Number);
  const [h, m] = time.split(":").map(Number);
  const dt = new Date(Date.UTC(y, (mo || 1) - 1, d || 1, h || 0, m || 0) + Math.round(delayMin) * 60000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { date: `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`, time: `${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}` };
}

export function planReturnJourney(options: {
  outbound: JourneyResult;
  returnDate: string;
  returnTime: string;
  returnDurationMin: number;
  priority: Priority;
}): ReturnPlan | null {
  const departureUtc = departureUtcFromLocal(options.returnDate, options.returnTime, options.outbound.destination.tz);
  if (!departureUtc) return null;
  const inbound = analyzeJourney({
    mode: options.outbound.mode,
    origin: options.outbound.destination,
    destination: options.outbound.origin,
    departureUtc,
    durationMin: options.returnDurationMin,
    priority: options.priority,
    via: options.outbound.via ? [...options.outbound.via].reverse() : undefined,
  });
  return { outbound: options.outbound, inbound };
}

export function planMultiLeg(legs: LegInput[], priority: Priority): JourneyResult[] {
  const results: JourneyResult[] = [];
  for (const leg of legs) {
    const departureUtc = departureUtcFromLocal(leg.date, leg.time, leg.origin.tz);
    if (!departureUtc) continue;
    results.push(
      analyzeJourney({
        mode: leg.mode,
        origin: leg.origin,
        destination: leg.destination,
        departureUtc,
        durationMin: leg.durationMin,
        priority,
      }),
    );
  }
  return results;
}
