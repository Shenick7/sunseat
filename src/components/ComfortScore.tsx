import { useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import { compareComfort } from "../lib/comfort";
import type { JourneyResult } from "../lib/journey";

export function ComfortScore({ result, meanCloudCoverPct }: { result: JourneyResult; meanCloudCoverPct: number | null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const comparison = compareComfort(result, meanCloudCoverPct);
  const verdict =
    comparison.better === "left" ? t("comfortBetterLeft") : comparison.better === "right" ? t("comfortBetterRight") : t("comfortClose");

  return (
    <section className="panel comfort-panel" aria-labelledby="comfort-heading">
      <p className="eyebrow">{t("comfortTitle")}</p>
      <h2 id="comfort-heading">{t("comfortTitle")}</h2>
      <p className="note">{t("comfortIntro")}</p>
      <div className="stats">
        <div>
          <span>
            {t("left")} · {t("comfortTitle")}
          </span>
          <strong>{comparison.left.score}/100</strong>
        </div>
        <div>
          <span>
            {t("right")} · {t("comfortTitle")}
          </span>
          <strong>{comparison.right.score}/100</strong>
        </div>
      </div>
      <p>{verdict}</p>
      <p className="hint">{t("comfortDisclaimer")}</p>
      <button type="button" className="primary-lite" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {t("comfortFormula")}
      </button>
      {open && <p className="hint formula">{comparison.formula}</p>}
    </section>
  );
}
