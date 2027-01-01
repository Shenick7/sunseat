import { useI18n } from "../i18n/I18nContext";
import type { MessageKey } from "../i18n";
import type { AirportConditionsHint as Hint, MetarCondition } from "../lib/metar";

const CONDITION_KEYS: Record<MetarCondition, MessageKey> = {
  clear: "metarClear",
  few: "metarFew",
  partly: "metarPartly",
  "mostly-cloudy": "metarMostlyCloudy",
  overcast: "metarOvercast",
  mist: "metarMist",
  haze: "metarHaze",
  smoke: "metarSmoke",
  fog: "metarFog",
  rain: "metarRain",
  drizzle: "metarDrizzle",
  thunderstorm: "metarThunder",
  snow: "metarSnow",
  dust: "metarDust",
  unknown: "metarUnknown",
};

function freshnessKey(minutes: number): { key: MessageKey; n?: number } {
  if (minutes < 1) return { key: "metarFreshJustNow" };
  if (minutes === 1) return { key: "metarFreshMinute" };
  if (minutes < 60) return { key: "metarFreshMinutes", n: minutes };
  const hours = Math.round(minutes / 60);
  if (hours === 1) return { key: "metarFreshHour" };
  return { key: "metarFreshHours", n: hours };
}

export function AirportConditionsHint({ hints }: { hints: Hint[] }) {
  const { t } = useI18n();
  if (hints.length === 0) return null;

  return (
    <section className="panel metar-hint" aria-labelledby="metar-heading">
      <p className="eyebrow">{t("metarEyebrow")}</p>
      <h2 id="metar-heading">{t("metarTitle")}</h2>
      <p className="note">{t("metarCurrentNotForecast")}</p>
      <ul className="metar-list">
        {hints.map((hint) => {
          const end = hint.end === "departure" ? t("metarEndDeparture") : t("metarEndArrival");
          const headline = t(CONDITION_KEYS[hint.condition], { end, label: hint.conditionLabel });
          const fresh = freshnessKey(hint.freshnessMinutes);
          return (
            <li key={`${hint.end}-${hint.iata}`}>
              <p className="metar-airport">
                {t("metarAirportLine", { city: hint.city, code: hint.iata })}
                {" · "}
                {hint.end === "departure" ? t("metarDepartureEnd") : t("metarArrivalEnd")}
              </p>
              <p className="metar-headline" role="status">
                {headline}
              </p>
              <p className="metar-views">
                {hint.viewsLimited ? t("metarViewsLimited") : t("metarViewsOpen")}
              </p>
              <p className="hint">{t("metarObservedAt", { time: hint.observedAtIst })}</p>
              <p className="hint">{fresh.n == null ? t(fresh.key) : t(fresh.key, { n: fresh.n })}</p>
            </li>
          );
        })}
      </ul>
      <p className="hint">{t("metarSource")}</p>
    </section>
  );
}
