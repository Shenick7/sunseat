import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../i18n/I18nContext";
import type { MessageKey } from "../i18n";
import {
  defaultLayoutId,
  layoutsForMode,
  recommendSeats,
  type CabinZone,
  type DeckLevel,
  type SeatCell,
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
  const [deck, setDeck] = useState<DeckLevel>("lower");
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
  const layoutName = t((layout.nameKey as MessageKey) || "layout");

  return (
    <section className="panel seat-panel" id="seats">
      <p className="eyebrow">{t("seatMap")}</p>
      <h2>{t("pickLayout")}</h2>
      <p className="note">{translateNotice(layout, t)}</p>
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
                {t(item.nameKey as MessageKey)}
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
      {layout.render === "sleeper-bus" && (
        <div className="deck-toggle" role="group" aria-label={t("deckToggle")}>
          <button type="button" className={deck === "lower" ? "on" : ""} onClick={() => setDeck("lower")}>
            {t("lowerDeck")}
          </button>
          <button type="button" className={deck === "upper" ? "on" : ""} onClick={() => setDeck("upper")}>
            {t("upperDeck")}
          </button>
        </div>
      )}
      <p className="hint">
        {t("preferredSide", {
          side: preferredSide === "either" ? t("eitherWindow") : t("windowSide", { side: preferredSide === "left" ? t("left") : t("right") }),
          count: travellers,
          seats: travellers === 1 ? t("seatSingular") : t("seatPlural"),
        })}
      </p>
      <SeatCanvas
        layout={layout}
        layoutName={layoutName}
        recommendedIds={recommendedIds}
        familyIds={familyIds}
        deck={deck}
      />
      <ul className="seat-legend">
        <li>
          <span className="swatch rec" /> {t("recommendedWindow")}
        </li>
        <li>
          <span className="swatch fam" /> {t("familyBlock")}
        </li>
        <li>
          <span className="swatch aisle" /> {t("aisle")}
        </li>
        {mode === "flight" && (
          <li>
            <span className="swatch wing" /> {t("wingZone")}
          </li>
        )}
      </ul>
      {layout.mode === "train" && <p className="hint">{t("coachDirectionCaveat")}</p>}
      {layout.render === "sleeper-bay" && <p className="hint">{t("berthWindowHint")}</p>}
    </section>
  );
}

function translateNotice(layout: SeatLayout, t: (key: MessageKey, vars?: Record<string, string | number>) => string): string {
  if (layout.mode === "train") return t("noticeTrain");
  if (layout.mode === "bus") return t("noticeBus");
  return t("noticeFlight");
}

function SeatCanvas({
  layout,
  layoutName,
  recommendedIds,
  familyIds,
  deck,
}: {
  layout: SeatLayout;
  layoutName: string;
  recommendedIds: Set<string>;
  familyIds: Set<string>;
  deck: DeckLevel;
}) {
  const { t } = useI18n();
  if (layout.render === "sleeper-bay") {
    return (
      <div className="coach-map bay-map" role="grid" aria-label={t("seatMapAria", { name: layoutName })}>
        {Array.from({ length: layout.rows }, (_, index) => index + 1).map((bay) => (
          <SleeperBay
            key={bay}
            bay={bay}
            layout={layout}
            recommendedIds={recommendedIds}
            familyIds={familyIds}
          />
        ))}
      </div>
    );
  }
  if (layout.render === "first-class") {
    return (
      <div className="coach-map first-map" role="grid" aria-label={t("seatMapAria", { name: layoutName })}>
        {Array.from({ length: layout.rows }, (_, index) => index + 1).map((row) => {
          const seats = layout.seats.filter((seat) => seat.row === row);
          const group = seats[0]?.group ?? "";
          const coupe = group.startsWith("coupe");
          const letter = group.split("-")[1] ?? "";
          return (
            <div key={row} className="first-block" role="row">
              <div className="first-room">
                <p className="bay-label">{coupe ? t("coupeLabel", { letter }) : t("cabinLabel", { letter })}</p>
                <div className="window-rail" aria-hidden="true">
                  {t("windowRail")}
                </div>
                <div className={`first-berths ${coupe ? "coupe" : "cabin"}`}>
                  {seats.map((seat) => (
                    <SeatChip key={seat.id} seat={seat} recommendedIds={recommendedIds} familyIds={familyIds} />
                  ))}
                </div>
              </div>
              <AisleMark />
            </div>
          );
        })}
      </div>
    );
  }
  if (layout.render === "sleeper-bus") {
    return (
      <div className="coach-map bus-sleeper-map" role="grid" aria-label={t("seatMapAria", { name: layoutName })}>
        {Array.from({ length: layout.rows }, (_, index) => index + 1).map((row) => {
          const seats = layout.seats.filter((seat) => seat.row === row && seat.deck === deck);
          const single = seats.filter((seat) => seat.side === "left");
          const doubles = seats.filter((seat) => seat.side === "right").sort((a, b) => a.col - b.col);
          return (
            <div key={row} className="seat-row sleeper-bus-row" role="row">
              {single.map((seat) => (
                <SeatChip key={seat.id} seat={seat} recommendedIds={recommendedIds} familyIds={familyIds} />
              ))}
              <AisleMark />
              {doubles.map((seat) => (
                <SeatChip key={seat.id} seat={seat} recommendedIds={recommendedIds} familyIds={familyIds} />
              ))}
            </div>
          );
        })}
      </div>
    );
  }

  const rows = [...new Set(layout.seats.map((seat) => seat.row))].sort((a, b) => a - b);
  return (
    <div className="coach-map" role="grid" aria-label={t("seatMapAria", { name: layoutName })}>
      {rows.map((row) => {
        const seats = layout.seats.filter((seat) => seat.row === row).sort((a, b) => a.col - b.col);
        const chunks: SeatCell[][] = [[]];
        for (const seat of seats) {
          chunks[chunks.length - 1].push(seat);
          if (layout.aisleAfter.includes(seat.col)) chunks.push([]);
        }
        return (
          <div key={row} className="seat-row" role="row">
            <span className="row-index" aria-hidden="true">
              {row}
            </span>
            {chunks
              .filter((chunk) => chunk.length > 0)
              .map((chunk, index, all) => (
                <div key={`${row}-${index}`} className="seat-cluster">
                  {chunk.map((seat) => (
                    <SeatChip key={seat.id} seat={seat} recommendedIds={recommendedIds} familyIds={familyIds} />
                  ))}
                  {index < all.length - 1 ? <AisleMark /> : null}
                </div>
              ))}
          </div>
        );
      })}
    </div>
  );
}

function SleeperBay({
  bay,
  layout,
  recommendedIds,
  familyIds,
}: {
  bay: number;
  layout: SeatLayout;
  recommendedIds: Set<string>;
  familyIds: Set<string>;
}) {
  const { t } = useI18n();
  const seats = layout.seats.filter((seat) => seat.bay === bay);
  const benchA = seats.filter((seat) => seat.group === "bench-a");
  const benchB = seats.filter((seat) => seat.group === "bench-b");
  const side = seats.filter((seat) => seat.group === "side");
  return (
    <article className="sleeper-bay" role="row" aria-label={t("bayLabel", { n: bay })}>
      <p className="bay-label">{t("bayLabel", { n: bay })}</p>
      <div className="bay-body">
        <div className="main-cabin">
          <div className="window-rail" aria-hidden="true">
            {t("windowRail")}
          </div>
          <p className="bay-caption">{t("mainCabin")}</p>
          <div className="bench-row">
            {benchA.map((seat) => (
              <SeatChip key={seat.id} seat={seat} recommendedIds={recommendedIds} familyIds={familyIds} />
            ))}
          </div>
          <div className="bench-row facing">
            {benchB.map((seat) => (
              <SeatChip key={seat.id} seat={seat} recommendedIds={recommendedIds} familyIds={familyIds} />
            ))}
          </div>
        </div>
        <AisleMark vertical />
        <div className="side-berths">
          <p className="bay-caption">{t("sideBerths")}</p>
          {side.map((seat) => (
            <SeatChip key={seat.id} seat={seat} recommendedIds={recommendedIds} familyIds={familyIds} />
          ))}
          <div className="window-rail opposite" aria-hidden="true">
            {t("windowRail")}
          </div>
        </div>
      </div>
    </article>
  );
}

function AisleMark({ vertical = false }: { vertical?: boolean }) {
  const { t } = useI18n();
  return (
    <span className={`aisle-gap ${vertical ? "vertical" : ""}`} role="presentation" data-aisle="true">
      {t("aisle")}
    </span>
  );
}

function SeatChip({
  seat,
  recommendedIds,
  familyIds,
}: {
  seat: SeatCell;
  recommendedIds: Set<string>;
  familyIds: Set<string>;
}) {
  const { t } = useI18n();
  const classes = [
    "seat",
    seat.window ? "window" : "",
    recommendedIds.has(seat.id) ? "rec" : "",
    familyIds.has(seat.id) ? "fam" : "",
    seat.wing || seat.engine ? "wing" : "",
    seat.tag === "LB" || seat.tag === "SL" ? "priority-window" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const sideLabel = seat.side === "center" ? t("cabinMiddle") : seat.side === "left" ? t("left") : t("right");
  return (
    <span
      className={classes}
      title={seat.notes ?? seat.label}
      role="gridcell"
      aria-label={t("seatAria", { label: seat.label, side: sideLabel })}
      data-seat={seat.label}
    >
      <strong>{seat.number}</strong>
      {seat.tag ? <em>{seat.tag}</em> : null}
    </span>
  );
}
