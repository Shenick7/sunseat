/** Minutes before each moment when the calendar alarm fires. */
export const REMINDER_LEAD_MIN = 10;

export interface CalendarMoment {
  uid: string;
  startUtc: Date;
  endUtc: Date;
  summary: string;
  description: string;
  location: string;
  alarmDescription: string;
}

function pad(value: number, width = 2): string {
  return String(value).padStart(width, "0");
}

/** UTC stamp in iCalendar form: YYYYMMDDTHHMMSSZ */
export function icsUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n/g, "\n")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** RFC 5545 line folding at 75 octets, continuation lines start with a space. */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const chars = [...line];
  const parts: string[] = [];
  let current = "";
  let limit = 75;
  for (const char of chars) {
    const next = current + char;
    if (encoder.encode(next).length > limit) {
      parts.push(current);
      current = char;
      limit = 74;
    } else {
      current = next;
    }
  }
  if (current) parts.push(current);
  return parts.join("\r\n ");
}

function alarmBlock(moment: CalendarMoment, leadMin: number): string[] {
  return [
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(moment.alarmDescription)}`,
    `TRIGGER:-PT${Math.max(1, Math.round(leadMin))}M`,
    "END:VALARM",
  ];
}

/**
 * Build a VCALENDAR an iPhone Calendar app can import.
 * Times are UTC (Z). Each event carries a DISPLAY alarm.
 */
export function buildReminderCalendar(
  moments: CalendarMoment[],
  options?: { calendarName?: string; stampUtc?: Date; leadMin?: number },
): string {
  const stamp = options?.stampUtc ?? new Date();
  const leadMin = options?.leadMin ?? REMINDER_LEAD_MIN;
  const name = options?.calendarName ?? "SunSeat golden-hour moments";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SunSeat//Golden-hour moments//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(name)}`,
  ];
  for (const moment of moments) {
    const end = moment.endUtc.getTime() > moment.startUtc.getTime() ? moment.endUtc : new Date(moment.startUtc.getTime() + 10 * 60000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(moment.uid)}`,
      `DTSTAMP:${icsUtcStamp(stamp)}`,
      `DTSTART:${icsUtcStamp(moment.startUtc)}`,
      `DTEND:${icsUtcStamp(end)}`,
      `SUMMARY:${escapeIcsText(moment.summary)}`,
      `DESCRIPTION:${escapeIcsText(moment.description)}`,
      `LOCATION:${escapeIcsText(moment.location)}`,
      "STATUS:CONFIRMED",
      "TRANSP:OPAQUE",
      ...alarmBlock(moment, leadMin),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

export function calendarFileName(originCity: string, destCity: string, isoDate: string): string {
  const slug = `${originCity}-${destCity}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return `sunseat-golden-hour-${slug || "trip"}-${isoDate}.ics`;
}
