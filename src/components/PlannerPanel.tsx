import { useMemo, useState } from "react";
import { estimateDurationMin, routeDistanceKm, type JourneyResult } from "../lib/journey";
import {
  applyDelayMinutes,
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
  onApplyTime: (time: string) => void;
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
      }),
    [mode, origin, destination, date, durationMin, priority, customTime],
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
        <p className="eyebrow">Smart delay</p>
        <h2>Shift departure and recalculate</h2>
        <div className="chip-row">
          {[15, 30, 60, 90].map((mins) => (
            <button key={mins} type="button" onClick={() => onApplyTime(applyDelayMinutes(time, mins))}>
              +{mins}m
            </button>
          ))}
        </div>
        <div className="inline-fields">
          <label>
            Custom delay (min)
            <input
              type="number"
              value={customDelay}
              onChange={(event) => setCustomDelay(event.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={() => onApplyTime(applyDelayMinutes(time, Number(customDelay) || 0))}
          >
            Apply delay
          </button>
        </div>
      </section>

      <section className="panel" id="compare">
        <p className="eyebrow">Best departure</p>
        <h2>Compare times on this route</h2>
        <div className="inline-fields">
          <label>
            Custom time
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
                {slot.recommended ? " · recommended" : ""}
              </strong>
              <span>
                {slot.result.verdict.side === "either"
                  ? "Either window"
                  : `${slot.result.verdict.side} window`}{" "}
                · daylight {Math.round(slot.result.daylightMin)} min · night {Math.round(slot.result.nighttimeMin)} min
              </span>
              <span>
                Direct sun L {Math.round(slot.result.leftDirectSunMin)} / R {Math.round(slot.result.rightDirectSunMin)} min
                {slot.result.events[0]
                  ? ` · ${slot.result.events[0].kind} ${slot.result.events[0].timeLabel}`
                  : " · no sunrise/sunset in trip"}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel" id="return">
        <p className="eyebrow">Return journey</p>
        <h2>Calculate the way back on its own</h2>
        <p className="hint">The return trip uses its own date, time, and sun angle. It is not a left/right flip of the outbound call.</p>
        <div className="when-row">
          <label>
            Return date
            <input type="date" value={returnDate} onChange={(event) => setReturnDate(event.target.value)} />
          </label>
          <label>
            Return departure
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
        <p className="eyebrow">Multi-leg</p>
        <h2>Add another train, bus, or flight</h2>
        <div className="mode-switch compact" role="tablist" aria-label="Leg mode">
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
          <PlaceField label="Leg from" mode={legMode} value={legOrigin} placeholder="City or code" onChange={setLegOrigin} />
          <PlaceField label="Leg to" mode={legMode} value={legDest} placeholder="City or code" onChange={setLegDest} />
        </div>
        <div className="when-row">
          <label>
            Leg date
            <input type="date" value={legDate} onChange={(event) => setLegDate(event.target.value)} />
          </label>
          <label>
            Leg departure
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
          Add leg
        </button>
        {multi.map((leg) => (
          <div key={`${leg.origin.id}-${leg.destination.id}-${leg.departureUtc.toISOString()}`} className="return-card">
            <strong>
              {leg.origin.city} → {leg.destination.city} · {leg.mode}
            </strong>
            <p>{leg.verdict.headline}</p>
            <p className="hint">
              {formatDuration(leg.durationMin)} · {leg.routeLabel}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
