import { useI18n } from "../i18n/I18nContext";
import type { MessageKey } from "../i18n";
import {
  summariseJourneyWeather,
  weatherCodeLabel,
  type WeatherState,
} from "../lib/weather";
import type { JourneyResult } from "../lib/journey";

function noticeKey(status: WeatherState["status"], notice: string): MessageKey {
  if (status === "offline") return "weatherOffline";
  if (status === "unavailable") return "weatherUnavailable";
  if (status === "out-of-range") return "weatherOutOfRange";
  if (status === "ready") return "weatherReady";
  if (notice.startsWith("Offline")) return "weatherCachedOffline";
  if (notice.startsWith("Weather request failed")) return "weatherFailedCache";
  if (status === "cached") return "weatherCached";
  return "weatherUnavailable";
}

export function WeatherPanel({ result, weather }: { result: JourneyResult; weather: WeatherState }) {
  const { t } = useI18n();
  const end = new Date(result.departureUtc.getTime() + result.durationMin * 60000);
  const summary = weather.forecast ? summariseJourneyWeather(weather.forecast, result.departureUtc, end) : null;

  return (
    <section className="panel weather-panel" aria-labelledby="weather-heading">
      <p className="eyebrow">{t("astronomicalTitle")}</p>
      <h2 id="weather-heading">{t("weatherTitle")}</h2>
      <p className="note">{t("astronomicalBody")}</p>
      <p className="hint" role="status">
        {t(noticeKey(weather.status, weather.notice))}
      </p>
      {weather.freshnessLabel && <p className="hint">{weather.freshnessLabel}</p>}
      {summary && (
        <>
          <div className="stats triple">
            <div>
              <span>{t("cloudCover")}</span>
              <strong>{summary.meanCloudCoverPct == null ? "—" : `${Math.round(summary.meanCloudCoverPct)}%`}</strong>
            </div>
            <div>
              <span>{t("temperature")}</span>
              <strong>{summary.meanTempC == null ? "—" : `${summary.meanTempC.toFixed(1)}°C`}</strong>
            </div>
            <div>
              <span>{t("uvIndex")}</span>
              <strong>{summary.maxUvIndex == null ? "—" : summary.maxUvIndex.toFixed(1)}</strong>
            </div>
          </div>
          <div className="stats">
            <div>
              <span>{t("rainChance")}</span>
              <strong>{summary.maxPrecipProbPct == null ? "—" : `${Math.round(summary.maxPrecipProbPct)}%`}</strong>
            </div>
            <div>
              <span>{t("visibility")}</span>
              <strong>
                {summary.minVisibilityM == null ? "—" : `${(summary.minVisibilityM / 1000).toFixed(1)} km`}
              </strong>
            </div>
            <div>
              <span>{t("conditions")}</span>
              <strong>{weatherCodeLabel(summary.dominantCode)}</strong>
            </div>
          </div>
          {summary.cloudSoftensSun && <p className="hint">{t("cloudSoftens")}</p>}
          {summary.fogLikely && <p className="hint">{t("fogNote")}</p>}
        </>
      )}
      <p className="hint">{t("weatherAttribution")}</p>
    </section>
  );
}
