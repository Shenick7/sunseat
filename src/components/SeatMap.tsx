import { useEffect, useMemo, useState } from "react";
import {
  defaultLayoutId,
  layoutsForMode,
  recommendSeats,
  type CabinZone,
  type SeatLayout,
} from "../lib/seats";
import type { TravelMode, WindowSide } from "../lib/types";

interface SeatMapProps {
  mode: TravelMode;
  preferredSide: WindowSide | "either";
}

export function SeatMap({ mode, preferredSide }: SeatMapProps) {
  const layouts = layoutsForMode(mode);
  const [layoutId, setLayoutId] = useState(defaultLayoutId(mode));
  const [travellers, setTravellers] = useState(1);
  const [cabin, setCabin] = useState<CabinZone | "any">("any");
  const layout = layouts.find((item) => item.id === layoutId) ?? layouts[0];

  useEffect(() => {
    setLayoutId(defaultLayoutId(mode));
  }, [mode]);

  const recommendation = useMemo(() => {
    if (!layout) return null;
    return recommendSeats(layout, preferredSide, travellers, cabin);
  }, [layout, preferredSide, travellers, cabin]);

  if (!layout || !recommendation) return null;

  const recommendedIds = new Set(recommendation.recommended.map((seat) => seat.id));
  const familyIds = new Set(recommendation.family.map((seat) => seat.id));

  return (
    <section className="panel seat-panel" id="seats">
      <p className="eyebrow">Seat map</p>
      <h2>Pick a coach or cabin layout</h2>
      <p className="note">{recommendation.notice}</p>
      <div className="seat-controls">
        <label>
          Layout
          <select value={layout.id} onChange={(event) => setLayoutId(event.target.value)}>
            {layouts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Travellers
          <select value={travellers} onChange={(event) => setTravellers(Number(event.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </label>
        {mode === "flight" && (
          <label>
            Cabin
            <select value={cabin} onChange={(event) => setCabin(event.target.value as CabinZone | "any")}>
              <option value="any">Any cabin</option>
              <option value="front">Front</option>
              <option value="middle">Middle</option>
              <option value="rear">Rear</option>
            </select>
          </label>
        )}
      </div>
      <p className="hint">
        Preferred side: {preferredSide === "either" ? "either window" : `${preferredSide} window`}. Family planner
        highlights up to {travellers} adjacent seat{travellers === 1 ? "" : "s"}.
      </p>
      <SeatGrid layout={layout} recommendedIds={recommendedIds} familyIds={familyIds} />
      <ul className="seat-legend">
        <li>
          <span className="swatch rec" /> Recommended window
        </li>
        <li>
          <span className="swatch fam" /> Family block
        </li>
        <li>
          <span className="swatch wing" /> Wing / engine zone
        </li>
      </ul>
      {layout.notes
        .filter((note) => note !== recommendation.notice)
        .map((note) => (
          <p key={note} className="hint">
            {note}
          </p>
        ))}
    </section>
  );
}

function SeatGrid({
  layout,
  recommendedIds,
  familyIds,
}: {
  layout: SeatLayout;
  recommendedIds: Set<string>;
  familyIds: Set<string>;
}) {
  const rows = [...new Set(layout.seats.map((seat) => seat.row))].sort((a, b) => a - b);
  return (
    <div className="seat-grid" role="grid" aria-label={`${layout.name} seat map`}>
      {rows.map((row) => (
        <div key={row} className="seat-row" role="row">
          {layout.seats
            .filter((seat) => seat.row === row)
            .sort((a, b) => a.col - b.col)
            .map((seat) => {
              const classes = [
                "seat",
                seat.window ? "window" : "",
                recommendedIds.has(seat.id) ? "rec" : "",
                familyIds.has(seat.id) ? "fam" : "",
                seat.wing || seat.engine ? "wing" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <span key={seat.id} className={classes} title={seat.notes ?? seat.label} role="gridcell">
                  {seat.label}
                </span>
              );
            })}
        </div>
      ))}
    </div>
  );
}
