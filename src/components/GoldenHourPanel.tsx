import { memo, useMemo, useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import type { MessageKey } from "../i18n";
import {
  buildGoldenHourTimeline,
  goldenHourCalendar,
  goldenHourCalendarName,
  goldenHourSummaryText,
  type GoldenHourItem,
} from "../lib/goldenHour";
import type { JourneyResult } from "../lib/journey";
import { offerCalendarFile } from "../lib/remind";
import { shareUrlFromState, type ShareTripState } from "../lib/shareUrl";
import { formatClock, zoneAbbreviation } from "../lib/time";

function kindLabel(kind: GoldenHourItem["kind"], t: (key: MessageKey) => string): string {
  if (kind === "sunrise") return t("sunrise");
  if (kind === "sunset") return t("sunset");
  if (kind === "golden-hour") return t("goldenHour");
  if (kind === "blue-hour") return t("blueHour");
  return t("scenicStretch");
}

function sideLabel(item: GoldenHourItem, t: (key: MessageKey, vars?: Record<string, string | number>) => string): string {
  if (item.side === "left" || item.side === "right") {
    return t("windowSide", { side: item.side === "left" ? t("left") : t("right") });
  }
  if (item.side === "both") return t("sideBoth");
  if (item.side === "ahead" || item.side === "behind") return t("sunSide", { side: item.side });
  if (item.side === "either") return t("eitherWindow");
  return t("goldenHourSideUnknown");
}

export const GoldenHourPanel = memo(function GoldenHourPanel({
  result,
  shareState,
  compact = false,
}: {
  result: JourneyResult;
  shareState: ShareTripState;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const [note, setNote] = useState("");
  const timeline = useMemo(() => buildGoldenHourTimeline(result), [result]);
  const shareUrl = shareUrlFromState(shareState, undefined, "/golden-hour");
  const computedLabel = `${formatClock(timeline.computedAtUtc, result.displayTz)} ${zoneAbbreviation(timeline.computedAtUtc, result.displayTz)}`;

  async function remindMe() {
    setNote("");
    const ics = goldenHourCalendar(result, timeline);
    if (!ics.includes("BEGIN:VEVENT")) {
      setNote(t("goldenHourNoReminder"));
      return;
    }
    try {
      const outcome = await offerCalendarFile(ics, goldenHourCalendarName(result));
      setNote(outcome === "shared" ? t("goldenHourRemindShared") : t("goldenHourRemindSaved"));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setNote(t("goldenHourRemindFailed"));
    }
  }

  async function shareSummary() {
    const text = goldenHourSummaryText(result, timeline, shareUrl);
    try {
      if (navigator.share) {
        await navigator.share({ title: t("goldenHourTitle"), text, url: shareUrl });
        setNote(t("shareOpened"));
        return;
      }
      await navigator.clipboard.writeText(text);
      setNote(t("goldenHourSummaryCopied"));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(text);
        setNote(t("goldenHourSummaryCopied"));
      } catch {
        setNote(t("shareFailed"));
      }
    }
  }

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(goldenHourSummaryText(result, timeline, shareUrl));
      setNote(t("goldenHourSummaryCopied"));
    } catch {
      setNote(t("shareFailed"));
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setNote(t("linkCopied"));
    } catch {
      setNote(t("shareFailed"));
    }
  }

  const visible = compact ? timeline.sunEvents : timeline.items;

  return (
    <section className={`panel golden-hour-panel ${compact ? "is-compact" : ""}`} id="golden-hour" aria-labelledby="golden-hour-heading">
      <p className="eyebrow">{t("goldenHourEyebrow")}</p>
      <h2 id="golden-hour-heading">{compact ? t("goldenHourTeaserTitle") : t("goldenHourTitle")}</h2>
      <p className="note">{t("goldenHourIntro")}</p>
      <p className="golden-hour-verdict">{result.verdict.headline}</p>
      {result.altitudeNote && <p className="hint">{result.altitudeNote}</p>}

      {timeline.sunEvents.length === 0 ? (
        <p className="hint" role="status">
          {t("noSunriseSunset")}
        </p>
      ) : null}

      {visible.length > 0 ? (
        <ol className="golden-hour-timeline">
          {visible.map((item) => (
            <li key={item.id} className={`golden-hour-item kind-${item.kind}`}>
              <p className="golden-hour-kind">{kindLabel(item.kind, t)}</p>
              <strong>
                {item.scenicName ? `${item.scenicName} · ` : ""}
                {item.startMin === item.endMin ? item.startLabel : `${item.startLabel} → ${item.endLabel}`}
                <span>
                  {" "}
                  {item.originTzAbbr}
                </span>
              </strong>
              <span>{item.dateLabel}</span>
              {item.localDiffers ? (
                <span>
                  {t("goldenHourLocalTime", {
                    time: item.startMin === item.endMin ? item.localStartLabel : `${item.localStartLabel} → ${item.localEndLabel}`,
                    tz: item.localTzAbbr,
                  })}
                </span>
              ) : (
                <span>{t("goldenHourOriginTime", { tz: item.originTzAbbr, city: result.origin.city })}</span>
              )}
              <span>
                {sideLabel(item, t)} · {t("nearPlace", { place: item.placeLabel })}
              </span>
              {item.kind === "scenic" ? (
                <>
                  <span>{t("scenicPotential")}</span>
                  {item.scenicConfidence ? (
                    <span>
                      {t("scenicConfidence")}: {item.scenicConfidence}
                    </span>
                  ) : null}
                  {item.scenicNote ? <span>{item.scenicNote}</span> : null}
                </>
              ) : null}
              {item.kind === "golden-hour" || item.kind === "blue-hour" ? <span>{t("goldenHourPhotoNote")}</span> : null}
            </li>
          ))}
        </ol>
      ) : compact ? null : (
        <p className="hint">{t("goldenHourEmpty")}</p>
      )}

      {!compact && timeline.scenic.length === 0 ? <p className="hint">{t("goldenHourNoScenic")}</p> : null}

      {compact ? (
        <p className="golden-hour-more">
          <a href={`/golden-hour${typeof window === "undefined" ? "" : window.location.search}`}>{t("goldenHourOpenFull")}</a>
        </p>
      ) : (
        <>
          <div className="share-actions golden-hour-actions">
            <button type="button" className="primary" onClick={() => void remindMe()} disabled={timeline.items.every((item) => !item.remindable)}>
              {t("goldenHourRemind")}
            </button>
            <button type="button" onClick={() => void shareSummary()}>
              {t("goldenHourShare")}
            </button>
            <button type="button" onClick={() => void copySummary()}>
              {t("copySummary")}
            </button>
            <button type="button" onClick={() => void copyLink()}>
              {t("copyLink")}
            </button>
          </div>
          <p className="hint">{t("goldenHourRemindHint", { n: timeline.reminderLeadMin })}</p>
          {note && (
            <p className="hint" role="status">
              {note}
            </p>
          )}
        </>
      )}

      <p className="hint">{t("goldenHourComputed", { time: computedLabel })}</p>
      <p className="hint">{t("goldenHourSolarSource")}</p>
      {!compact && <p className="hint">{t("goldenHourScenicSource")}</p>}
    </section>
  );
});
