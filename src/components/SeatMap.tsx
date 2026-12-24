import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../i18n/I18nContext";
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
  layoutId?: string;
  onLayoutChange?: (layoutId: string) => void;
}

export function SeatMap({ mode, preferredSide, layoutId: layoutIdProp, onLayoutChange }: SeatMapProps) {
  const { t } = useI18n();
  const layouts = layoutsForMode(mode);
  const [layoutIdState, setLayoutIdState] = useState(layoutIdProp || defaultLayoutId(mode));
  const layoutId = layoutIdProp || layoutIdState;
  const [travellers, setTravellers] = useState(1);
  const [cabin, setCabin] = useState<CabinZone | "any">("any");
  const layout = layouts.find((item) => item.id === layoutId) ?? layouts[0];

  useEffect(() => {
    if (layoutIdProp && layoutsForMode(mode).some((item) => item.id === layoutIdProp)) {
      setLayoutIdState(layoutIdProp);
      return;
    }
    const next = defaultLayoutId(mode);
    setLayoutIdState(next);
    onLayoutChange?.(next);
    // Restore a shared layout when present; otherwise reset to the mode default.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      <p className="eyebrow">{t("seatMap")}</p>
      <h2>{t("pickLayout")}</h2>
      <p className="note">{recommendation.notice}</p>
      <div className="seat-controls">
        <label>
          {t("layout")}
          <select
            value={layout.id}
            onChange={(event) => {
              setLayoutIdState(event.target.value);
              onLayoutChange?.(event.target.value);
            }}
          >
            {layouts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("travellers")}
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
            {t("cabin")}
            <select value={cabin} onChange={(event) => setCabin(event.target.value as CabinZone | "any")}>
              <option value="any">{t("cabinAny")}</option>
              <option value="front">{t("cabinFront")}</option>
              <option value="middle">{t("cabinMiddle")}</option>
              <option value="rear">{t("cabinRear")}</option>
            </select>
          </label>
        )}
      </div>
      <p className="hint">
        {t("preferredSide", {
          side: preferredSide === "either" ? t("eitherWindow") : t("windowSide", { side: preferredSide === "left" ? t("left") : t("right") }),
          count: travellers,
          plural: travellers === 1 ? "" : "s",
        })}
      </p>
      <SeatGrid layout={layout} recommendedIds={recommendedIds} familyIds={familyIds} />
      <ul className="seat-legend">
        <li>
          <span className="swatch rec" /> {t("recommendedWindow")}
        </li>
        <li>
          <span className="swatch fam" /> {t("familyBlock")}
        </li>
        <li>
          <span className="swatch wing" /> {t("wingZone")}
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
