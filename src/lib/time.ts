export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function partsInZone(date: Date, timeZone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const bag: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour: Number(bag.hour),
    minute: Number(bag.minute),
    second: Number(bag.second),
  };
}

function offsetMs(date: Date, timeZone: string): number {
  const parts = partsInZone(date, timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - date.getTime();
}

/** Convert a wall-clock time in `timeZone` to an absolute Date. */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  let utc = wallAsUtc - offsetMs(new Date(wallAsUtc), timeZone);
  utc = wallAsUtc - offsetMs(new Date(utc), timeZone);
  // DST spring-forward gap: wall time does not exist. Shift forward past the
  // gap instead of silently landing before it (zone-dependent before).
  const check = partsInZone(new Date(utc), timeZone);
  const checkAsUtc = Date.UTC(check.year, check.month - 1, check.day, check.hour, check.minute, 0);
  if (checkAsUtc !== wallAsUtc) {
    // Spring-forward gap: the wall time does not exist. Shift forward by
    // the gap size (offset change across the transition), then solve for
    // that real wall time. (Abs-diff overshoots east of UTC: Sydney 02:30
    // landed at 04:30 instead of 03:30.)
    const gap =
      Math.abs(
        offsetMs(new Date(wallAsUtc + 86400000), timeZone) -
          offsetMs(new Date(wallAsUtc - 86400000), timeZone),
      ) || 3600000;
    const target = wallAsUtc + gap;
    utc = target - offsetMs(new Date(target), timeZone);
    utc = target - offsetMs(new Date(utc), timeZone);
  }
  return new Date(utc);
}

export function zonedParts(date: Date, timeZone: string): ZonedParts {
  return partsInZone(date, timeZone);
}

export function formatClock(date: Date, timeZone: string): string {
  const parts = partsInZone(date, timeZone);
  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const minute = String(parts.minute).padStart(2, "0");
  const suffix = parts.hour < 12 ? "AM" : "PM";
  return `${hour12}:${minute} ${suffix}`;
}

export function formatDateLabel(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function isoDateInZone(date: Date, timeZone: string): string {
  const parts = partsInZone(date, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function isRealIsoDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const probe = new Date(Date.UTC(y, mo - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d;
}

export function parseIsoDate(iso: string): { year: number; month: number; day: number } {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
}

export function addDaysIso(iso: string, days: number): string {
  const { year, month, day } = parseIsoDate(iso);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

export function formatDuration(totalMin: number, locale: "en" | "hi" | "ta" = "en"): string {
  const rounded = Math.max(0, Math.round(totalMin));
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  if (locale === "hi") {
    if (hours === 0) return `${minutes} मिनट`;
    if (minutes === 0) return `${hours} घंटे`;
    return `${hours} घंटे ${minutes} मिनट`;
  }
  if (locale === "ta") {
    if (hours === 0) return `${minutes} நிமிடம்`;
    if (minutes === 0) return `${hours} மணி`;
    return `${hours} மணி ${minutes} நிமிடம்`;
  }
  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
}

export function zoneAbbreviation(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "short",
  }).formatToParts(date);
  return parts.find((part) => part.type === "timeZoneName")?.value ?? timeZone;
}
