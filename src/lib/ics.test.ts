import { describe, expect, it } from "vitest";
import { buildReminderCalendar, calendarFileName, escapeIcsText, foldIcsLine, icsUtcStamp } from "./ics";

describe("iCalendar reminders", () => {
  it("stamps UTC instants in iCalendar form", () => {
    expect(icsUtcStamp(new Date("2026-12-24T12:32:00.000Z"))).toBe("20261224T123200Z");
  });

  it("escapes commas, semicolons, and newlines", () => {
    expect(escapeIcsText("Sunset, left; near\nPune")).toBe("Sunset\\, left\\; near\\nPune");
  });

  it("folds long lines for RFC 5545", () => {
    const folded = foldIcsLine(`SUMMARY:${"A".repeat(90)}`);
    expect(folded).toContain("\r\n ");
    expect(folded.split("\r\n")[0]?.length).toBeLessThanOrEqual(75);
  });

  it("writes a DISPLAY alarm a few minutes before the event", () => {
    const ics = buildReminderCalendar(
      [
        {
          uid: "sunset-test@getsunseat.pages.dev",
          startUtc: new Date("2026-12-24T12:32:00.000Z"),
          endUtc: new Date("2026-12-24T12:42:00.000Z"),
          summary: "Sunset · left window",
          description: "Sunset near Robertsonpet",
          location: "Near Robertsonpet",
          alarmDescription: "Sunset in 10 minutes",
        },
      ],
      { stampUtc: new Date("2026-12-24T08:00:00.000Z"), leadMin: 10, calendarName: "SunSeat test" },
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("METHOD:PUBLISH");
    expect(ics).toContain("DTSTART:20261224T123200Z");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("ACTION:DISPLAY");
    expect(ics).toContain("TRIGGER:-PT10M");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics.endsWith("\r\n")).toBe(true);
  });

  it("builds a stable download name", () => {
    expect(calendarFileName("Chennai", "Bengaluru", "2027-01-02")).toBe(
      "sunseat-golden-hour-chennai-bengaluru-2027-01-02.ics",
    );
  });
});
