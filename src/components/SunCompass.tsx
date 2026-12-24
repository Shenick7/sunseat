import { useEffect, useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import { angleDelta, normalizeDegrees } from "../lib/geo";
import { solarPosition } from "../lib/solar";

type CompassStatus = "idle" | "ready" | "denied" | "nosensor" | "need-location";

export function SunCompass() {
  const { t } = useI18n();
  const [status, setStatus] = useState<CompassStatus>("idle");
  const [lat, setLat] = useState<number | null>(null);
  const [lon, setLon] = useState<number | null>(null);
  const [heading, setHeading] = useState(0);
  const [manual, setManual] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (manual) return;
    function onOrient(event: DeviceOrientationEvent) {
      const webkit = event as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const next =
        typeof webkit.webkitCompassHeading === "number"
          ? webkit.webkitCompassHeading
          : event.alpha == null
            ? null
            : normalizeDegrees(360 - event.alpha);
      if (next == null) {
        setStatus((current) => (current === "ready" ? current : "nosensor"));
        return;
      }
      setHeading(next);
      setStatus("ready");
    }
    window.addEventListener("deviceorientation", onOrient);
    return () => window.removeEventListener("deviceorientation", onOrient);
  }, [manual]);

  async function start() {
    setManual(false);
    // iOS requires the orientation permission inside the tap gesture.
    const req = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    if (typeof req === "function") { try { await req(); } catch { /* handled below */ } }
    if (!navigator.geolocation) {
      setStatus("need-location");
      setManual(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude);
        setLon(position.coords.longitude);
        const hasOrientation = "DeviceOrientationEvent" in window;
        if (!hasOrientation) {
          setStatus("nosensor");
          setManual(true);
          return;
        }
        const request = (
          DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
        ).requestPermission;
        if (typeof request === "function") {
          void request()
            .then((result) => {
              if (result !== "granted") {
                setStatus("denied");
                setManual(true);
              }
            })
            .catch(() => {
              setStatus("denied");
              setManual(true);
            });
        }
        window.setTimeout(() => {
          setStatus((current) => {
            if (current === "ready" || current === "denied") return current;
            setManual(true);
            return "nosensor";
          });
        }, 1200);
      },
      () => {
        setStatus("denied");
        setManual(true);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  }

  const sun = lat != null && lon != null ? solarPosition(now, lat, lon) : null;
  const relative = sun ? angleDelta(heading, sun.azimuth) : 0;
  const sunUp = sun != null && sun.elevation > -0.833;

  return (
    <section className="panel compass-panel" id="compass" aria-labelledby="compass-heading">
      <p className="eyebrow">{t("tabCompass")}</p>
      <h2 id="compass-heading">{t("compassTitle")}</h2>
      <p className="note">{t("compassIntro")}</p>
      <div className="chip-row">
        <button type="button" className="primary-lite" onClick={() => void start()}>
          {t("compassStart")}
        </button>
      </div>
      {(manual || status === "denied" || status === "nosensor" || status === "need-location") && (
        <label className="manual-heading">
          {t("compassManual")}
          <input
            type="range"
            min={0}
            max={359}
            value={Math.round(heading)}
            onChange={(event) => {
              setManual(true);
              setHeading(Number(event.target.value));
            }}
          />
          <span>{Math.round(heading)}°</span>
        </label>
      )}
      {status === "denied" && <p className="hint">{t("compassDenied")}</p>}
      {status === "nosensor" && <p className="hint">{t("compassNoSensor")}</p>}
      {status === "need-location" && <p className="hint">{t("compassNeedLocation")}</p>}
      {lat == null && status === "idle" && <p className="hint">{t("compassNeedLocation")}</p>}
      {sun && (
        <>
          <div className="compass-face" aria-hidden="true">
            <div className="compass-needle" style={{ transform: `rotate(${sunUp ? relative : 0}deg)` }} />
            <span>N</span>
          </div>
          <dl className="readout">
            <div>
              <dt>{t("compassSunBearing")}</dt>
              <dd>{Math.round(sun.azimuth)}°</dd>
            </div>
            <div>
              <dt>{t("compassDeviceHeading")}</dt>
              <dd>{Math.round(heading)}°</dd>
            </div>
            <div>
              <dt>{t("sunElevation")}</dt>
              <dd>{sun.elevation.toFixed(1)}°</dd>
            </div>
            <div>
              <dt>{t("compassRelative")}</dt>
              <dd>{sunUp ? `${Math.round(relative)}°` : t("compassUnavailable")}</dd>
            </div>
          </dl>
          <p className="hint">{sunUp ? t("compassHint") : t("compassUnavailable")}</p>
        </>
      )}
    </section>
  );
}
