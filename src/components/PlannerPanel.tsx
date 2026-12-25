import { useMemo, useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import { estimateDurationMin, routeDistanceKm, type JourneyResult } from "../lib/journey";
import {
  applyDelayToDateTime,
  compareDepartureTimes,
  DEFAULT_COMPARE_TIMES,
  planMultiLeg,
  planReturnJourney,
  type LegInput,
} from "../lib/planner";
import { formatDuration } from "../lib/time";
import type { Place, Priority, TravelMode } from "../lib/types";
import { PlaceField } from "./PlaceField";

interface PlannerPanelProps {
  result: JourneyResult;
  mode: TravelMode;
  origin: Place;
  destination: Place;
  date: string;
  time: string;
  durationMin: number;
  priority: Priority;
  onApplyTime: (time: string, date?: string) => void;
}

export function PlannerPanel({
  result,
  mode,
  origin,
  destination,
  date,
  time,
  durationMin,
  priority,
  onApplyTime,
}: PlannerPanelProps) {
  const { t, locale } = useI18n();
  const [customTime, setCustomTime] = useState("09:30");
  const [customDelay, setCustomDelay] = useState("20");
  const [returnDate, setReturnDate] = useState(date);
  const [returnTime, setReturnTime] = useState("18:00");
  const [legs, setLegs] = useState<LegInput[]>([]);
  const [legMode, setLegMode] = useState<TravelMode>(mode);
  const [legOrigin, setLegOrigin] = useState<Place | null>(destination);
  const [legDest, setLegDest] = useState<Place | null>(null);
  const [legDate, setLegDate] = useState(date);
  const [legTime, setLegTime] = useState("18:00");

  const slots = useMemo(
    () =>
      compareDepartureTimes({
        mode,
        origin,
        destination,
        date,
        durationMin,
        priority,
        times: [...DEFAULT_COMPARE_TIMES, customTime].filter((value, index, all) => all.indexOf(value) === index),
        via: result.via,
      }),
    [mode, origin, destination, date, durationMin, priority, customTime, result.via],
  );

  const returnPlan = useMemo(
    () =>
      planReturnJourney({
        outbound: result,
        returnDate,
        returnTime,
        returnDurationMin: durationMin,
        priority,
      }),
    [result, returnDate, returnTime, durationMin, priority],
  );

  const multi = useMemo(() => planMultiLeg(legs, priority), [legs, priority]);

  return (
    <div className="planner-stack">
      <section className="panel" id="delay">
        <p className="eyebrow">{t("smartDelay")}</p>
        <h2>{t("shiftDeparture")}</h2>
        <div className="chip-row">
          {[15, 30, 60, 90].map((mins) => (
            <button key={mins} type="button" onClick={() => { const n = applyDelayToDateTime(date, time, mins); onApplyTime(n.time, n.date); }}>
              +{mins}m
            </button>
          ))}
        </div>
        <div className="inline-fields">
          <label>
            {t("customDelay")}
            <input
              type="number"
              value={customDelay}
              onChange={(event) => setCustomDelay(event.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={() => { const n = applyDelayToDateTime(date, time, Number(customDelay) || 0); onApplyTime(n.time, n.date); }}
          >
            {t("applyDelay")}
          </button>
        </div>
      </section>

      <section className="panel" id="compare">
        <p className="eyebrow">{t("bestDeparture")}</p>
        <h2>{t("compareTimes")}</h2>
        <div className="inline-fields">
          <label>
            {t("customTime")}
            <input type="time" value={customTime} onChange={(event) => setCustomTime(event.target.value)} />
          </label>
        </div>
        <div className="compare-table" role="table" aria-label="Departure comparison">
          {slots.map((slot) => (
            <button
              key={slot.time}
              type="button"
              className={`compare-row ${slot.recommended ? "best" : ""}`}
              onClick={() => onApplyTime(slot.time)}
            >
              <strong>
                {slot.time}
                {slot.recommended ? ` · ${t("recommended")}` : ""}
              </strong>
              <span>
                {slot.result.verdict.side === "either"
                  ? t("eitherWindowCap")
                  : t("windowSide", { side: slot.result.verdict.side === "left" ? t("left") : t("right") })}{" "}
                · {t("daylightDuration")} {Math.round(slot.result.daylightMin)} · {t("nighttimeDuration")}{" "}
                {Math.round(slot.result.nighttimeMin)}
              </span>
              <span>
                {t("directSunlight")} L {Math.round(slot.result.leftDirectSunMin)} / R {Math.round(slot.result.rightDirectSunMin)}
                {slot.result.events[0]
                  ? ` · ${slot.result.events[0].kind === "sunrise" ? t("sunrise") : t("sunset")} ${slot.result.events[0].timeLabel}`
                  : ` · ${t("noSunriseSunset")}`}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel" id="return">
        <p className="eyebrow">{t("returnJourney")}</p>
        <h2>{t("calculateReturn")}</h2>
        <p className="hint">{t("returnHint")}</p>
        <div className="when-row">
          <label>
            {t("returnDate")}
            <input type="date" value={returnDate} onChange={(event) => setReturnDate(event.target.value)} />
          </label>
          <label>
            {t("returnDeparture")}
            <input type="time" value={returnTime} onChange={(event) => setReturnTime(event.target.value)} />
          </label>
        </div>
        {returnPlan && (
          <div className="return-card">
            <strong>{returnPlan.inbound.verdict.headline}</strong>
            <p>{returnPlan.inbound.verdict.detail}</p>
            <p className="hint">
              {returnPlan.inbound.origin.city} → {returnPlan.inbound.destination.city} · daylight{" "}
              {Math.round(returnPlan.inbound.daylightMin)} min · night {Math.round(returnPlan.inbound.nighttimeMin)} min
            </p>
          </div>
        )}
      </section>

      <section className="panel" id="legs">
        <p className="eyebrow">{t("multiLeg")}</p>
        <h2>{t("addLegTitle")}</h2>
        <div className="mode-switch compact" role="tablist" aria-label={t("legMode")}>
          {(["train", "bus", "flight"] as TravelMode[]).map((item) => (
            <button
              key={item}
              type="button"
              className={legMode === item ? "on" : ""}
              onClick={() => setLegMode(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="route-row">
          <PlaceField label={t("legFrom")} mode={legMode} value={legOrigin} placeholder={t("placePlaceholder")} onChange={setLegOrigin} />
          <PlaceField label={t("legTo")} mode={legMode} value={legDest} placeholder={t("placePlaceholder")} onChange={setLegDest} />
        </div>
        <div className="when-row">
          <label>
            {t("legDate")}
            <input type="date" value={legDate} onChange={(event) => setLegDate(event.target.value)} />
          </label>
          <label>
            {t("legDeparture")}
            <input type="time" value={legTime} onChange={(event) => setLegTime(event.target.value)} />
          </label>
        </div>
        <button
          type="button"
          className="primary-lite"
          onClick={() => {
            if (!legOrigin || !legDest) return;
            const distance = routeDistanceKm(legOrigin, legDest, legMode);
            setLegs((current) => [
              ...current,
              {
                mode: legMode,
                origin: legOrigin,
                destination: legDest,
                date: legDate,
                time: legTime,
                durationMin: estimateDurationMin(distance, legMode),
              },
            ]);
          }}
        >
          {t("addLeg")}
        </button>
        {multi.map((leg) => (
          <div key={`${leg.origin.id}-${leg.destination.id}-${leg.departureUtc.toISOString()}`} className="return-card">
            <strong>
              {leg.origin.city} → {leg.destination.city} · {leg.mode}
            </strong>
            <p>{leg.verdict.headline}</p>
            <p className="hint">
              {formatDuration(leg.durationMin, locale)} · {leg.routeLabel}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
