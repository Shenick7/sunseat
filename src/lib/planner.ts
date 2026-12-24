import { analyzeJourney, type JourneyResult } from "./journey";
import { parseIsoDate, zonedTimeToUtc } from "./time";
import type { Place, Priority, TravelMode } from "./types";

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
  if (!year || !month || !day || Number.isNaN(hour) || Number.isNaN(minute)) return null;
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
    });
    slots.push({ time, result, recommended: false });
  }
  if (slots.length === 0) return slots;

  const scored = slots.map((slot) => {
    const shade = Math.max(slot.result.leftShadePct, slot.result.rightShadePct);
    const harsh = Math.min(slot.result.leftHarshMin, slot.result.rightHarshMin);
    const nightBonus = slot.result.daylightMin < 1 ? 8 : 0;
    const viewBonus = options.priority === "views" ? slot.result.events.length * 6 : 0;
    return { slot, score: shade - harsh * 0.15 + nightBonus + viewBonus };
  });
  scored.sort((a, b) => b.score - a.score);
  const bestTime = scored[0]?.slot.time;
  return slots.map((slot) => ({ ...slot, recommended: slot.time === bestTime }));
}

export function applyDelayMinutes(time: string, delayMin: number): string {
  const [hour, minute] = time.split(":").map(Number);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return time;
  const total = ((hour * 60 + minute + delayMin) % 1440 + 1440) % 1440;
  const nextHour = Math.floor(total / 60);
  const nextMinute = total % 60;
  return `${String(nextHour).padStart(2, "0")}:${String(nextMinute).padStart(2, "0")}`;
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
