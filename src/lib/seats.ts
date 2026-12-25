import type { TravelMode, WindowSide } from "./types";

export type SeatKind = "window" | "aisle" | "middle" | "berth" | "side";
export type CabinZone = "front" | "middle" | "rear";
export type LayoutRender = "row-aisle" | "sleeper-bay" | "first-class" | "sleeper-bus";
export type DeckLevel = "lower" | "upper";

export interface SeatCell {
  id: string;
  label: string;
  number: string;
  tag: string;
  row: number;
  col: number;
  side: WindowSide | "center";
  kind: SeatKind;
  window: boolean;
  wing?: boolean;
  engine?: boolean;
  notes?: string;
  bay?: number;
  deck?: DeckLevel;
  group?: string;
}

export interface SeatLayout {
  id: string;
  mode: TravelMode;
  name: string;
  nameKey: string;
  rows: number;
  cols: number;
  seats: SeatCell[];
  windowLetters: string[];
  notes: string[];
  render: LayoutRender;
  aisleAfter: number[];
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
  number: string,
  tag: string,
  row: number,
  col: number,
  side: WindowSide | "center",
  kind: SeatKind,
  window: boolean,
  extra: Partial<SeatCell> = {},
): SeatCell {
  const label = extra.label ?? (tag ? `${number} ${tag}` : number);
  return { id, label, number, tag, row, col, side, kind, window, ...extra };
}

function chairCoach(
  id: string,
  name: string,
  nameKey: string,
  rows: number,
  seatsPerRow: number,
  leftCount: number,
  tags: { tag: string; side: WindowSide; window: boolean; kind: SeatKind }[],
): SeatLayout {
  const seats: SeatCell[] = [];
  for (let row = 1; row <= rows; row += 1) {
    for (let index = 0; index < seatsPerRow; index += 1) {
      const spec = tags[index];
      const number = String((row - 1) * seatsPerRow + index + 1);
      const col = index < leftCount ? index : index + 1;
      seats.push(
        cell(`${id}-${number}`, number, spec.tag, row, col, spec.side, spec.kind, spec.window),
      );
    }
  }
  return {
    id,
    mode: "train",
    name,
    nameKey,
    rows,
    cols: seatsPerRow + 1,
    seats,
    windowLetters: [],
    notes: [
      "Chair-car coaches can also be reversed. Confirm left and right after boarding by facing the direction of travel.",
    ],
    render: "row-aisle",
    aisleAfter: [leftCount - 1],
  };
}

const TAGS_2S = [
  { tag: "WS", side: "left" as const, window: true, kind: "window" as const },
  { tag: "M", side: "left" as const, window: false, kind: "middle" as const },
  { tag: "A", side: "left" as const, window: false, kind: "aisle" as const },
  { tag: "A", side: "right" as const, window: false, kind: "aisle" as const },
  { tag: "M", side: "right" as const, window: false, kind: "middle" as const },
  { tag: "WS", side: "right" as const, window: true, kind: "window" as const },
];

const TAGS_CC = [
  { tag: "WS", side: "left" as const, window: true, kind: "window" as const },
  { tag: "M", side: "left" as const, window: false, kind: "middle" as const },
  { tag: "A", side: "left" as const, window: false, kind: "aisle" as const },
  { tag: "A", side: "right" as const, window: false, kind: "aisle" as const },
  { tag: "WS", side: "right" as const, window: true, kind: "window" as const },
];

const TAGS_EC = [
  { tag: "WS", side: "left" as const, window: true, kind: "window" as const },
  { tag: "A", side: "left" as const, window: false, kind: "aisle" as const },
  { tag: "A", side: "right" as const, window: false, kind: "aisle" as const },
  { tag: "WS", side: "right" as const, window: true, kind: "window" as const },
];

function sleeperBayLayout(
  id: string,
  name: string,
  nameKey: string,
  bays: number,
  berthsPerBay: 6 | 8 | 9,
): SeatLayout {
  const seats: SeatCell[] = [];
  for (let bay = 1; bay <= bays; bay += 1) {
    const base = (bay - 1) * berthsPerBay;
    if (berthsPerBay === 9) {
      const pattern: { offset: number; tag: string; col: number; window: boolean; kind: SeatKind; side: WindowSide }[] = [
        { offset: 1, tag: "LB", col: 0, window: true, kind: "berth", side: "left" },
        { offset: 2, tag: "MB", col: 1, window: false, kind: "berth", side: "left" },
        { offset: 3, tag: "UB", col: 2, window: true, kind: "berth", side: "left" },
        { offset: 4, tag: "LB", col: 0, window: true, kind: "berth", side: "left" },
        { offset: 5, tag: "MB", col: 1, window: false, kind: "berth", side: "left" },
        { offset: 6, tag: "UB", col: 2, window: true, kind: "berth", side: "left" },
        { offset: 7, tag: "SL", col: 4, window: true, kind: "side", side: "right" },
        { offset: 8, tag: "SM", col: 4, window: false, kind: "side", side: "right" },
        { offset: 9, tag: "SU", col: 4, window: true, kind: "side", side: "right" },
      ];
      for (const item of pattern) {
        const number = String(base + item.offset);
        const bench = item.offset <= 3 ? "bench-a" : item.offset <= 6 ? "bench-b" : "side";
        seats.push(
          cell(`${id}-${number}`, number, item.tag, bay, item.col, item.side, item.kind, item.window, {
            bay,
            group: bench,
          }),
        );
      }
    } else if (berthsPerBay === 8) {
      const pattern: { offset: number; tag: string; col: number; window: boolean; kind: SeatKind; side: WindowSide }[] = [
        { offset: 1, tag: "LB", col: 0, window: true, kind: "berth", side: "left" },
        { offset: 2, tag: "MB", col: 1, window: false, kind: "berth", side: "left" },
        { offset: 3, tag: "UB", col: 2, window: true, kind: "berth", side: "left" },
        { offset: 4, tag: "LB", col: 0, window: true, kind: "berth", side: "left" },
        { offset: 5, tag: "MB", col: 1, window: false, kind: "berth", side: "left" },
        { offset: 6, tag: "UB", col: 2, window: true, kind: "berth", side: "left" },
        { offset: 7, tag: "SL", col: 4, window: true, kind: "side", side: "right" },
        { offset: 8, tag: "SU", col: 4, window: true, kind: "side", side: "right" },
      ];
      for (const item of pattern) {
        const number = String(base + item.offset);
        const bench = item.offset <= 3 ? "bench-a" : item.offset <= 6 ? "bench-b" : "side";
        seats.push(
          cell(`${id}-${number}`, number, item.tag, bay, item.col, item.side, item.kind, item.window, {
            bay,
            group: bench,
          }),
        );
      }
    } else {
      const pattern: { offset: number; tag: string; col: number; window: boolean; kind: SeatKind; side: WindowSide }[] = [
        { offset: 1, tag: "LB", col: 0, window: true, kind: "berth", side: "left" },
        { offset: 2, tag: "UB", col: 1, window: true, kind: "berth", side: "left" },
        { offset: 3, tag: "LB", col: 0, window: true, kind: "berth", side: "left" },
        { offset: 4, tag: "UB", col: 1, window: true, kind: "berth", side: "left" },
        { offset: 5, tag: "SL", col: 3, window: true, kind: "side", side: "right" },
        { offset: 6, tag: "SU", col: 3, window: true, kind: "side", side: "right" },
      ];
      for (const item of pattern) {
        const number = String(base + item.offset);
        const bench = item.offset <= 2 ? "bench-a" : item.offset <= 4 ? "bench-b" : "side";
        seats.push(
          cell(`${id}-${number}`, number, item.tag, bay, item.col, item.side, item.kind, item.window, {
            bay,
            group: bench,
          }),
        );
      }
    }
  }
  return {
    id,
    mode: "train",
    name,
    nameKey,
    rows: bays,
    cols: berthsPerBay === 6 ? 4 : 5,
    seats,
    windowLetters: [],
    notes: [
      "Indian railway coaches can face either direction. A berth number cannot guarantee a fixed compass side until you board and see which way the coach is moving.",
      "Lower berths (LB) sit by the main-cabin window. Side lower (SL) sits by the opposite window.",
      ...(id === "3e"
        ? ["AC 3 Economy adds a side-middle berth (SM) between SL and SU, so each bay has 9 berths."]
        : []),
    ],
    render: "sleeper-bay",
    aisleAfter: [berthsPerBay === 6 ? 1 : 2],
  };
}

function firstClassLayout(): SeatLayout {
  const seats: SeatCell[] = [];
  const blocks: { kind: "coupe" | "cabin"; letter: string; count: number }[] = [
    { kind: "coupe", letter: "A", count: 2 },
    { kind: "cabin", letter: "B", count: 4 },
    { kind: "coupe", letter: "C", count: 2 },
    { kind: "cabin", letter: "D", count: 4 },
    { kind: "coupe", letter: "E", count: 2 },
    { kind: "cabin", letter: "F", count: 4 },
  ];
  let next = 1;
  blocks.forEach((block, index) => {
    const row = index + 1;
    for (let i = 0; i < block.count; i += 1) {
      const tag = i % 2 === 0 ? "LB" : "UB";
      const number = String(next);
      seats.push(
        cell(`1a-${number}`, number, tag, row, i, "left", "berth", true, {
          bay: row,
          group: `${block.kind}-${block.letter}`,
        }),
      );
      next += 1;
    }
  });
  return {
    id: "1a",
    mode: "train",
    name: "AC First Class (1A)",
    nameKey: "layout1a",
    rows: blocks.length,
    cols: 5,
    seats,
    windowLetters: [],
    notes: [
      "Indian railway coaches can face either direction. A berth number cannot guarantee a fixed compass side until you board and see which way the coach is moving.",
      "AC First Class uses 2-berth coupes and 4-berth cabins along the window wall, with a side corridor opposite.",
    ],
    render: "first-class",
    aisleAfter: [3],
  };
}

export const TRAIN_LAYOUTS: SeatLayout[] = [
  sleeperBayLayout("sl", "Sleeper (SL)", "layoutSl", 9, 8),
  sleeperBayLayout("3a", "AC 3 Tier (3A)", "layout3a", 9, 8),
  sleeperBayLayout("3e", "AC 3 Economy (3E)", "layout3e", 9, 9),
  sleeperBayLayout("2a", "AC 2 Tier (2A)", "layout2a", 9, 6),
  firstClassLayout(),
  chairCoach("cc", "Chair Car (CC)", "layoutCc", 16, 5, 3, TAGS_CC),
  chairCoach("ec", "Executive Chair Car (EC)", "layoutEc", 14, 4, 2, TAGS_EC),
  chairCoach("2s", "Second Sitting (2S)", "layout2s", 18, 6, 3, TAGS_2S),
  chairCoach("vb", "Vande Bharat Chair Car", "layoutVb", 16, 5, 3, TAGS_CC),
  chairCoach("vb-ec", "Vande Bharat Executive Chair Car", "layoutVbEc", 13, 4, 2, TAGS_EC),
  chairCoach("shatabdi", "Shatabdi Chair Car", "layoutShatabdi", 16, 5, 3, TAGS_CC),
];

function seaterBus(id: string, name: string, nameKey: string): SeatLayout {
  const seats: SeatCell[] = [];
  for (let row = 1; row <= 10; row += 1) {
    const base = (row - 1) * 4;
    const specs = [
      { n: base + 1, tag: "W", col: 0, side: "left" as const, window: true, kind: "window" as const },
      { n: base + 2, tag: "A", col: 1, side: "left" as const, window: false, kind: "aisle" as const },
      { n: base + 3, tag: "A", col: 3, side: "right" as const, window: false, kind: "aisle" as const },
      { n: base + 4, tag: "W", col: 4, side: "right" as const, window: true, kind: "window" as const },
    ];
    for (const spec of specs) {
      seats.push(cell(`${id}-${spec.n}`, String(spec.n), spec.tag, row, spec.col, spec.side, spec.kind, spec.window));
    }
  }
  return {
    id,
    mode: "bus",
    name,
    nameKey,
    rows: 10,
    cols: 5,
    seats,
    windowLetters: ["W"],
    notes: ["Left and right assume you face the front of the bus."],
    render: "row-aisle",
    aisleAfter: [1],
  };
}

function sleeperBus(id: string, name: string, nameKey: string): SeatLayout {
  const seats: SeatCell[] = [];
  for (let row = 1; row <= 8; row += 1) {
    const base = (row - 1) * 6;
    const specs: {
      n: number;
      tag: string;
      col: number;
      side: WindowSide;
      window: boolean;
      deck: DeckLevel;
    }[] = [
      { n: base + 1, tag: "SL", col: 0, side: "left", window: true, deck: "lower" },
      { n: base + 2, tag: "SU", col: 0, side: "left", window: true, deck: "upper" },
      { n: base + 3, tag: "DL", col: 2, side: "right", window: true, deck: "lower" },
      { n: base + 4, tag: "DL", col: 3, side: "right", window: false, deck: "lower" },
      { n: base + 5, tag: "DU", col: 2, side: "right", window: true, deck: "upper" },
      { n: base + 6, tag: "DU", col: 3, side: "right", window: false, deck: "upper" },
    ];
    for (const spec of specs) {
      seats.push(
        cell(`${id}-${spec.n}`, String(spec.n), spec.tag, row, spec.col, spec.side, "berth", spec.window, {
          deck: spec.deck,
        }),
      );
    }
  }
  return {
    id,
    mode: "bus",
    name,
    nameKey,
    rows: 8,
    cols: 4,
    seats,
    windowLetters: [],
    notes: [
      "Typical 1+2 sleeper: single berths on one side, double berths on the other. Confirm the operator’s actual coach.",
    ],
    render: "sleeper-bus",
    aisleAfter: [0],
  };
}

export const BUS_LAYOUTS: SeatLayout[] = [
  seaterBus("seater-2-2", "Seater 2+2", "layoutSeater"),
  seaterBus("semi-sleeper", "Semi-sleeper 2+2", "layoutSemiSleeper"),
  sleeperBus("sleeper-ac", "AC sleeper 1+2", "layoutSleeperAc"),
  sleeperBus("sleeper-nonac", "Non-AC sleeper 1+2", "layoutSleeperNonAc"),
];

function flightLayout(
  id: string,
  name: string,
  nameKey: string,
  rows: number,
  letters: { letter: string; col: number; side: WindowSide | "center"; window: boolean; kind: SeatKind }[],
  aisleAfter: number[],
  wingRows: number[],
  engineRows: number[],
): SeatLayout {
  const seats: SeatCell[] = [];
  for (let row = 1; row <= rows; row += 1) {
    for (const item of letters) {
      seats.push(
        cell(`${id}-${row}${item.letter}`, String(row), item.letter, row, item.col, item.side, item.kind, item.window, {
          label: `${row}${item.letter}`,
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
    nameKey,
    rows,
    cols: Math.max(...letters.map((item) => item.col)) + 1,
    seats,
    windowLetters: letters.filter((item) => item.window).map((item) => item.letter),
    notes: [
      "Window letters follow the common layout for this aircraft family. Individual airlines can omit or shift windows.",
      "Wing and engine rows are typical estimates, not a tail-specific survey.",
    ],
    render: "row-aisle",
    aisleAfter,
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
  { letter: "J", col: 10, side: "right" as const, window: true, kind: "window" as const },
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
  flightLayout("a320", "Narrowbody A320 / B737", "layoutA320", 30, NARROW, [2], [10, 11, 12, 13, 14, 15], [12, 13]),
  flightLayout("atr", "Regional ATR 72", "layoutAtr", 18, ATR, [1], [8, 9, 10], [9]),
  flightLayout("b787", "Widebody B787 / A350", "layoutB787", 36, WIDE_333, [2, 6], [16, 17, 18, 19, 20, 21], [18, 19]),
  flightLayout("b777", "Widebody B777", "layoutB777", 40, WIDE_343, [2, 7], [18, 19, 20, 21, 22, 23], [20, 21]),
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

function crossesAisle(layout: SeatLayout, a: SeatCell, b: SeatCell): boolean {
  const min = Math.min(a.col, b.col);
  const max = Math.max(a.col, b.col);
  return layout.aisleAfter.some((col) => min <= col && max > col);
}

function familyPool(seats: SeatCell[], preferredSide: WindowSide | "either"): SeatCell[] {
  const preferred =
    preferredSide === "either"
      ? seats
      : seats.filter((seat) => seat.side === preferredSide || seat.side === "center");
  return (preferred.length > 0 ? preferred : seats).slice().sort((a, b) => a.col - b.col || a.number.localeCompare(b.number, undefined, { numeric: true }));
}

function pickFamily(layout: SeatLayout, preferredSide: WindowSide | "either", count: number): SeatCell[] {
  const byRow = new Map<number, SeatCell[]>();
  for (const seat of layout.seats) {
    const list = byRow.get(seat.row) ?? [];
    list.push(seat);
    byRow.set(seat.row, list);
  }

  for (const row of [...byRow.keys()].sort((a, b) => a - b)) {
    const rowSeats = byRow.get(row) ?? [];
    if (layout.render === "sleeper-bay") {
      const main = rowSeats
        .filter((seat) => seat.group !== "side")
        .sort((a, b) => Number(a.number) - Number(b.number));
      const side = rowSeats
        .filter((seat) => seat.group === "side")
        .sort((a, b) => Number(a.number) - Number(b.number));
      const benchA = main.filter((seat) => seat.group === "bench-a");
      if (preferredSide === "right" && count <= side.length) return side.slice(0, count);
      if (count <= benchA.length) return benchA.slice(0, count);
      if (count <= main.length) return main.slice(0, count);
      const wholeBay = [...main, ...side];
      if (wholeBay.length >= count) return wholeBay.slice(0, count);
      continue;
    }

    if (layout.render === "first-class") {
      const pool = rowSeats.slice().sort((a, b) => Number(a.number) - Number(b.number));
      if (pool.length >= count) return pool.slice(0, count);
      continue;
    }

    const pool = familyPool(rowSeats, preferredSide);
    if (count > pool.length) {
      const whole = rowSeats.slice().sort((a, b) => a.col - b.col);
      if (whole.length >= count) return whole.slice(0, count);
    }
    for (let i = 0; i <= pool.length - count; i += 1) {
      const slice = pool.slice(i, i + count);
      const adjacent = slice.every((seat, index) => index === 0 || !crossesAisle(layout, slice[index - 1], seat));
      if (adjacent && slice.some((seat) => seat.window)) return slice;
    }
  }

  if (count > 1) {
    const fallback = layout.seats
      .filter((seat) => preferredSide === "either" || seat.side === preferredSide || seat.window)
      .slice(0, count);
    if (fallback.length === count) return fallback;
  }
  return layout.seats.slice(0, count);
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
    if (layout.mode === "train" && (layout.render === "sleeper-bay" || layout.render === "first-class")) {
      if (seat.tag !== "LB" && seat.tag !== "SL") return false;
    }
    if (preferredSide !== "either" && seat.side !== preferredSide) return false;
    if (cabin !== "any" && zoneOf(seat.row, layout.rows) !== cabin) return false;
    return true;
  });
  const clearWindows = windowSeats.filter((seat) => !seat.wing && !seat.engine);
  const recommended = (clearWindows.length > 0 ? clearWindows : windowSeats).slice(0, Math.max(4, count));
  const alternatives = layout.seats
    .filter((seat) => {
      if (!seat.window || seat.side === side) return false;
      if (layout.mode === "train" && (layout.render === "sleeper-bay" || layout.render === "first-class")) {
        return seat.tag === "LB" || seat.tag === "SL";
      }
      return true;
    })
    .slice(0, 4);

  const family = pickFamily(layout, preferredSide, count);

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

export function isAirlineTrainLabel(label: string): boolean {
  return /^\d+[A-F]$/i.test(label.trim());
}
