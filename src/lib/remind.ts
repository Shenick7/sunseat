/**
 * Hand an .ics file to the device. iPhone Safari often ignores the download
 * attribute, so we share the file when the OS allows it and otherwise open
 * the calendar blob so Calendar can import it.
 */
export async function offerCalendarFile(ics: string, filename: string): Promise<"shared" | "opened" | "downloaded"> {
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const file = new File([blob], filename, { type: "text/calendar" });
  if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "SunSeat golden-hour moments" });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
    }
  }

  const url = URL.createObjectURL(blob);
  const isiPhone = typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isiPhone) {
    const opened = window.open(url, "_blank", "noopener");
    if (!opened) window.location.assign(url);
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return "opened";
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}
