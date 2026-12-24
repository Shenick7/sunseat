import type { TravelMode, WindowSide } from "./types";

export type SeatKind = "window" | "aisle" | "middle" | "berth" | "side";
export type CabinZone = "front" | "middle" | "rear";

export interface SeatCell {
  id: string;
  label: string;
  row: number;
  col: number;
  side: WindowSide | "center";
  kind: SeatKind;
  window: boolean;
  wing?: boolean;
  engine?: boolean;
  notes?: string;
}

export interface SeatLayout {
  id: string;
  mode: TravelMode;
  name: string;
  rows: number;
  cols: number;
  seats: SeatCell[];
  windowLetters: string[];
  notes: string[];
}

export interface SeatRecommendation {
  layout: SeatLayout;
  preferredSide: WindowSide | "either";
  recommended: SeatCell[];
  alternatives: SeatCell[];
  family: SeatCell[];
  notice: string;
}

function cell(
  id: string,
  label: string,
  row: number,
  col: number,
  side: WindowSide | "center",
  kind: SeatKind,
  window: boolean,
  extra: Partial<SeatCell> = {},
): SeatCell {
  return { id, label, row, col, side, kind, window, ...extra };
}

function indianBerthLayout(
  id: string,
  name: string,
  bays: number,
  pattern: { label: string; col: number; side: WindowSide | "center"; window: boolean; kind: SeatKind }[],
): SeatLayout {
  const seats: SeatCell[] = [];
  const width = Math.max(...pattern.map((item) => item.col)) + 1;
  for (let bay = 0; bay < bays; bay += 1) {
    for (const item of pattern) {
      const number = bay * pattern.length + Number(item.label);
      seats.push(
        cell(
          `${id}-${number}`,
          String(number),
          bay,
          item.col,
          item.side,
          item.kind,
          item.window,
        ),
      );
    }
  }
  return {
    id,
    mode: "train",
    name,
    rows: bays,
    cols: width,
    seats,
    windowLetters: [],
    notes: [
      "Indian railway coaches can face either direction. A berth number cannot guarantee a fixed compass side until you board and see which way the coach is moving.",
    ],
  };
}

const SL_PATTERN = [
  { label: "1", col: 0, side: "left" as const, window: true, kind: "berth" as const },
  { label: "2", col: 1, side: "left" as const, window: false, kind: "berth" as const },
  { label: "3", col: 2, side: "left" as const, window: true, kind: "berth" as const },
  { label: "4", col: 4, side: "right" as const, window: true, kind: "berth" as const },
  { label: "5", col: 5, side: rightSide(), window: false, kind: "berth" as const },
  { label: "6", col: 6, side: "right" as const, window: true, kind: "berth" as const },
  { label: "7", col: 7, side: "right" as const, window: true, kind: "side" as const },
  { label: "8", col: 8, side: "right" as const, window: false, kind: "side" as const },
];

function rightSide(): "right" {
  return "right";
}

const THREE_A = SL_PATTERN;
const THREE_E = [
  { label: "1", col: 0, side: "left" as const, window: true, kind: "berth" as const },
  { label: "2", col: 1, side: "left" as const, window: false, kind: "berth" as const },
  { label: "3", col: 2, side: "left" as const, window: true, kind: "berth" as const },
  { label: "4", col: 4, side: "right" as const, window: true, kind: "berth" as const },
  { label: "5", col: 5, side: "right" as const, window: false, kind: "berth" as const },
  { label: "6", col: 6, side: "right" as const, window: true, kind: "berth" as const },
  { label: "7", col: 7, side: "right" as const, window: true, kind: "side" as const },
  { label: "8", col: 8, side: "right" as const, window: false, kind: "side" as const },
  { label: "9", col: 9, side: "right" as const, window: false, kind: "side" as const },
];
const TWO_A = [
  { label: "1", col: 0, side: "left" as const, window: true, kind: "berth" as const },
  { label: "2", col: 1, side: "left" as const, window: true, kind: "berth" as const },
  { label: "3", col: 3, side: "right" as const, window: true, kind: "berth" as const },
  { label: "4", col: 4, side: "right" as const, window: true, kind: "berth" as const },
  { label: "5", col: 5, side: "right" as const, window: true, kind: "side" as const },
  { label: "6", col: 6, side: "right" as const, window: false, kind: "side" as const },
];
const ONE_A = [
  { label: "1", col: 0, side: "left" as const, window: true, kind: "berth" as const },
  { label: "2", col: 1, side: "left" as const, window: true, kind: "berth" as const },
  { label: "3", col: 3, side: "right" as const, window: true, kind: "berth" as const },
  { label: "4", col: 4, side: "right" as const, window: true, kind: "berth" as const },
];

function chairLayout(
  id: string,
  name: string,
  rows: number,
  letters: { letter: string; col: number; side: WindowSide | "center"; window: boolean; kind: SeatKind }[],
): SeatLayout {
  const seats: SeatCell[] = [];
  for (let row = 1; row <= rows; row += 1) {
    for (const item of letters) {
      seats.push(
        cell(`${id}-${row}${item.letter}`, `${row}${item.letter}`, row, item.col, item.side, item.kind, item.window),
      );
    }
  }
  return {
    id,
    mode: "train",
    name,
    rows,
    cols: Math.max(...letters.map((item) => item.col)) + 1,
    seats,
    windowLetters: letters.filter((item) => item.window).map((item) => item.letter),
    notes: [
      "Chair-car coaches can also be reversed. Confirm left and right after boarding by facing the direction of travel.",
    ],
  };
}

const CC_LETTERS = [
  { letter: "A", col: 0, side: "left" as const, window: true, kind: "window" as const },
  { letter: "B", col: 1, side: "left" as const, window: false, kind: "middle" as const },
  { letter: "C", col: 2, side: "left" as const, window: false, kind: "aisle" as const },
  { letter: "D", col: 4, side: "right" as const, window: false, kind: "aisle" as const },
  { letter: "E", col: 5, side: "right" as const, window: true, kind: "window" as const },
];
const EC_LETTERS = [
  { letter: "A", col: 0, side: "left" as const, window: true, kind: "window" as const },
  { letter: "B", col: 1, side: "left" as const, window: false, kind: "aisle" as const },
  { letter: "C", col: 3, side: "right" as const, window: false, kind: "aisle" as const },
  { letter: "D", col: 4, side: "right" as const, window: true, kind: "window" as const },
];
const TWO_S = [
  { letter: "A", col: 0, side: "left" as const, window: true, kind: "window" as const },
  { letter: "B", col: 1, side: "left" as const, window: false, kind: "middle" as const },
  { letter: "C", col: 2, side: "left" as const, window: false, kind: "aisle" as const },
  { letter: "D", col: 4, side: "right" as const, window: false, kind: "aisle" as const },
  { letter: "E", col: 5, side: "right" as const, window: false, kind: "middle" as const },
  { letter: "F", col: 6, side: "right" as const, window: true, kind: "window" as const },
];

export const TRAIN_LAYOUTS: SeatLayout[] = [
  indianBerthLayout("sl", "Sleeper (SL)", 9, SL_PATTERN),
  indianBerthLayout("3a", "AC 3 Tier (3A)", 8, THREE_A),
  indianBerthLayout("3e", "AC 3 Economy (3E)", 9, THREE_E),
  indianBerthLayout("2a", "AC 2 Tier (2A)", 8, TWO_A),
  indianBerthLayout("1a", "AC First Class (1A)", 6, ONE_A),
  chairLayout("cc", "Chair Car (CC)", 18, CC_LETTERS),
  chairLayout("ec", "Executive Chair Car (EC)", 14, EC_LETTERS),
  chairLayout("2s", "Second Sitting (2S)", 20, TWO_S),
  chairLayout("vb", "Vande Bharat Chair Car", 16, CC_LETTERS),
  chairLayout("shatabdi", "Shatabdi Chair Car", 18, CC_LETTERS),
];

function busRow(
  layoutId: string,
  row: number,
  seats: { letter: string; col: number; side: WindowSide | "center"; window: boolean; kind: SeatKind }[],
): SeatCell[] {
  return seats.map((item) =>
    cell(`${layoutId}-${row}${item.letter}`, `${row}${item.letter}`, row, item.col, item.side, item.kind, item.window),
  );
}

function seaterBus(): SeatLayout {
  const seats: SeatCell[] = [];
  for (let row = 1; row <= 10; row += 1) {
    seats.push(
      ...busRow("seater", row, [
        { letter: "A", col: 0, side: "left", window: true, kind: "window" },
        { letter: "B", col: 1, side: "left", window: false, kind: "aisle" },
        { letter: "C", col: 3, side: "right", window: false, kind: "aisle" },
        { letter: "D", col: 4, side: "right", window: true, kind: "window" },
      ]),
    );
  }
  return {
    id: "seater-2-2",
    mode: "bus",
    name: "Seater 2+2",
    rows: 10,
    cols: 5,
    seats,
    windowLetters: ["A", "D"],
    notes: ["Left and right assume you face the front of the bus."],
  };
}

function semiSleeper(): SeatLayout {
  const layout = seaterBus();
  return {
    ...layout,
    id: "semi-sleeper",
    name: "Semi-sleeper 2+2",
    notes: ["Semi-sleeper windows follow the same 2+2 sides as a seater coach."],
  };
}

function sleeperBus(id: string, name: string): SeatLayout {
  const seats: SeatCell[] = [];
  for (let row = 1; row <= 8; row += 1) {
    seats.push(
      cell(`${id}-${row}L1`, `${row}L lower`, row, 0, "left", "berth", true),
      cell(`${id}-${row}L2`, `${row}L upper`, row, 1, "left", "berth", true),
      cell(`${id}-${row}S`, `${row} single`, row, 3, "right", "berth", true, {
        notes: "Single berth on the 2+1 side",
      }),
      cell(`${id}-${row}D1`, `${row} double lower`, row, 4, "right", "berth", false),
      cell(`${id}-${row}D2`, `${row} double upper`, row, 5, "right", "berth", false),
    );
  }
  return {
    id,
    mode: "bus",
    name,
    rows: 8,
    cols: 6,
    seats,
    windowLetters: [],
    notes: [
      "Typical 2+1 sleeper: one side has stacked singles against the window, the other has double berths. Confirm the operator’s actual coach.",
    ],
  };
}

export const BUS_LAYOUTS: SeatLayout[] = [
  seaterBus(),
  semiSleeper(),
  sleeperBus("sleeper-ac", "AC sleeper 2+1"),
  sleeperBus("sleeper-nonac", "Non-AC sleeper 2+1"),
];

function flightLayout(
  id: string,
  name: string,
  rows: number,
  letters: { letter: string; col: number; side: WindowSide | "center"; window: boolean; kind: SeatKind }[],
  wingRows: number[],
  engineRows: number[],
): SeatLayout {
  const seats: SeatCell[] = [];
  for (let row = 1; row <= rows; row += 1) {
    for (const item of letters) {
      seats.push(
        cell(`${id}-${row}${item.letter}`, `${row}${item.letter}`, row, item.col, item.side, item.kind, item.window, {
          wing: item.window && wingRows.includes(row),
          engine: item.window && engineRows.includes(row),
          notes: item.window && wingRows.includes(row) ? "Typical wing view obstruction" : undefined,
        }),
      );
    }
  }
  return {
    id,
    mode: "flight",
    name,
    rows,
    cols: Math.max(...letters.map((item) => item.col)) + 1,
    seats,
    windowLetters: letters.filter((item) => item.window).map((item) => item.letter),
    notes: [
      "Window letters follow the common layout for this aircraft family. Individual airlines can omit or shift windows.",
      "Wing and engine rows are typical estimates, not a tail-specific survey.",
    ],
  };
}

const NARROW = [
  { letter: "A", col: 0, side: "left" as const, window: true, kind: "window" as const },
  { letter: "B", col: 1, side: "left" as const, window: false, kind: "middle" as const },
  { letter: "C", col: 2, side: "left" as const, window: false, kind: "aisle" as const },
  { letter: "D", col: 4, side: "right" as const, window: false, kind: "aisle" as const },
  { letter: "E", col: 5, side: "right" as const, window: false, kind: "middle" as const },
  { letter: "F", col: 6, side: "right" as const, window: true, kind: "window" as const },
];
const ATR = [
  { letter: "A", col: 0, side: "left" as const, window: true, kind: "window" as const },
  { letter: "B", col: 1, side: "left" as const, window: false, kind: "aisle" as const },
  { letter: "C", col: 3, side: "right" as const, window: false, kind: "aisle" as const },
  { letter: "D", col: 4, side: "right" as const, window: true, kind: "window" as const },
];
const WIDE_333 = [
  { letter: "A", col: 0, side: "left" as const, window: true, kind: "window" as const },
  { letter: "B", col: 1, side: "left" as const, window: false, kind: "middle" as const },
  { letter: "C", col: 2, side: "left" as const, window: false, kind: "aisle" as const },
  { letter: "D", col: 4, side: "center" as const, window: false, kind: "aisle" as const },
  { letter: "E", col: 5, side: "center" as const, window: false, kind: "middle" as const },
  { letter: "F", col: 6, side: "center" as const, window: false, kind: "aisle" as const },
  { letter: "G", col: 8, side: "right" as const, window: false, kind: "aisle" as const },
  { letter: "H", col: 9, side: "right" as const, window: false, kind: "middle" as const },
  { letter: "K", col: 10, side: "right" as const, window: true, kind: "window" as const },
];
const WIDE_343 = [
  { letter: "A", col: 0, side: "left" as const, window: true, kind: "window" as const },
  { letter: "B", col: 1, side: "left" as const, window: false, kind: "middle" as const },
  { letter: "C", col: 2, side: "left" as const, window: false, kind: "aisle" as const },
  { letter: "D", col: 4, side: "center" as const, window: false, kind: "aisle" as const },
  { letter: "E", col: 5, side: "center" as const, window: false, kind: "middle" as const },
  { letter: "F", col: 6, side: "center" as const, window: false, kind: "middle" as const },
  { letter: "G", col: 7, side: "center" as const, window: false, kind: "aisle" as const },
  { letter: "H", col: 9, side: "right" as const, window: false, kind: "aisle" as const },
  { letter: "J", col: 10, side: "right" as const, window: false, kind: "middle" as const },
  { letter: "K", col: 11, side: "right" as const, window: true, kind: "window" as const },
];

export const FLIGHT_LAYOUTS: SeatLayout[] = [
  flightLayout("a320", "Narrowbody A320 / B737", 30, NARROW, [10, 11, 12, 13, 14, 15], [12, 13]),
  flightLayout("atr", "Regional ATR 72", 18, ATR, [8, 9, 10], [9]),
  flightLayout("b787", "Widebody B787 / A350", 36, WIDE_333, [16, 17, 18, 19, 20, 21], [18, 19]),
  flightLayout("b777", "Widebody B777", 40, WIDE_343, [18, 19, 20, 21, 22, 23], [20, 21]),
];

export function layoutsForMode(mode: TravelMode): SeatLayout[] {
  if (mode === "train") return TRAIN_LAYOUTS;
  if (mode === "bus") return BUS_LAYOUTS;
  return FLIGHT_LAYOUTS;
}

export function defaultLayoutId(mode: TravelMode): string {
  return layoutsForMode(mode)[0]?.id ?? "";
}

function zoneOf(row: number, rows: number): CabinZone {
  if (row <= Math.ceil(rows / 3)) return "front";
  if (row >= Math.ceil((rows * 2) / 3)) return "rear";
  return "middle";
}

export function recommendSeats(
  layout: SeatLayout,
  preferredSide: WindowSide | "either",
  travellers: number,
  cabin: CabinZone | "any" = "any",
): SeatRecommendation {
  const count = Math.min(6, Math.max(1, travellers));
  const side = preferredSide === "either" ? "left" : preferredSide;
  const windowSeats = layout.seats.filter((seat) => {
    if (!seat.window) return false;
    if (preferredSide !== "either" && seat.side !== preferredSide) return false;
    if (cabin !== "any" && zoneOf(seat.row, layout.rows) !== cabin) return false;
    return true;
  });
  const clearWindows = windowSeats.filter((seat) => !seat.wing && !seat.engine);
  const recommended = (clearWindows.length > 0 ? clearWindows : windowSeats).slice(0, Math.max(4, count));
  const alternatives = layout.seats
    .filter((seat) => seat.window && seat.side !== side)
    .slice(0, 4);

  const family: SeatCell[] = [];
  const byRow = new Map<number, SeatCell[]>();
  for (const seat of layout.seats) {
    const list = byRow.get(seat.row) ?? [];
    list.push(seat);
    byRow.set(seat.row, list);
  }
  for (const row of [...byRow.keys()].sort((a, b) => a - b)) {
    const rowSeats = (byRow.get(row) ?? []).sort((a, b) => a.col - b.col);
    const preferred = rowSeats.filter((seat) => preferredSide === "either" || seat.side === preferredSide || seat.side === "center");
    const pool = preferredSide === "either" ? rowSeats : preferred;
    for (let i = 0; i <= pool.length - count; i += 1) {
      const slice = pool.slice(i, i + count);
      const adjacent = slice.every((seat, index) => index === 0 || seat.col - slice[index - 1].col <= 2);
      if (adjacent && slice.some((seat) => seat.window)) {
        family.push(...slice);
        break;
      }
    }
    if (family.length >= count) break;
  }

  const notice =
    layout.mode === "train"
      ? "Indian railway coaches can face either direction, so these berth numbers cannot guarantee a compass side until boarding."
      : layout.mode === "bus"
        ? "Bus left and right assume you face the front of the coach."
        : "Window A is on the left when facing the nose. Confirm the aircraft type if the airline swaps equipment.";

  return {
    layout,
    preferredSide,
    recommended,
    alternatives,
    family: family.slice(0, count),
    notice,
  };
}
