import { useI18n } from "../i18n/I18nContext";
import type { JourneyResult } from "../lib/journey";
import { photographyWindows, scenicOpportunities } from "../lib/scenic";

export function ScenicPanel({ result }: { result: JourneyResult }) {
  const { t } = useI18n();
  const scenic = scenicOpportunities(result);
  const photos = photographyWindows(result);

  return (
    <div className="planner-stack">
      <section className="panel scenic-panel" id="scenic" aria-labelledby="scenic-heading">
        <p className="eyebrow">{t("tabScenic")}</p>
        <h2 id="scenic-heading">{t("scenicTitle")}</h2>
        <p className="note">{t("scenicIntro")}</p>
        {scenic.length === 0 ? (
          <p className="hint">{t("scenicNone")}</p>
        ) : (
          <ul className="events">
            {scenic.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>
                <span>
                  {t("scenicSide")}:{" "}
                  {item.side === "both" || item.side === "ahead"
                    ? t("sideBoth")
                    : item.side === "left"
                      ? t("left")
                      : t("right")}
                </span>
                <span>
                  {t("scenicWindow")}: {item.startLabel} → {item.endLabel}
                </span>
                <span>
                  {t("scenicConfidence")}: {item.confidence}
                </span>
                <span>{t("scenicDistance", { km: item.minDistanceKm.toFixed(1) })}</span>
                <span>{t("scenicPotential")}</span>
                <span>{item.note}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="panel" aria-labelledby="photo-heading">
        <p className="eyebrow">{t("photoTitle")}</p>
        <h2 id="photo-heading">{t("photoTitle")}</h2>
        {photos.length === 0 ? (
          <p className="hint">{t("photoNone")}</p>
        ) : (
          <ul className="events">
            {photos.map((item) => (
              <li key={item.id}>
                <strong>
                  {item.kind === "golden-hour"
                    ? t("goldenHour")
                    : item.kind === "blue-hour"
                      ? t("blueHour")
                      : item.kind === "sunrise"
                        ? t("sunrise")
                        : t("sunset")}{" "}
                  {item.startLabel}
                  {item.endLabel !== item.startLabel ? ` → ${item.endLabel}` : ""}
                </strong>
                <span>
                  {item.side === "left" || item.side === "right"
                    ? t("windowSide", { side: item.side === "left" ? t("left") : t("right") })
                    : item.side}
                </span>
                <span>{item.wording}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
