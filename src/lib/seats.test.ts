import { describe, expect, it } from "vitest";
import {
  BUS_LAYOUTS,
  FLIGHT_LAYOUTS,
  TRAIN_LAYOUTS,
  isAirlineTrainLabel,
  layoutsForMode,
  recommendSeats,
} from "./seats";

describe("authentic Indian Railways layouts", () => {
  it("never uses airline-style 1A-1F labels on train coaches", () => {
    for (const layout of TRAIN_LAYOUTS) {
      for (const seat of layout.seats) {
        expect(isAirlineTrainLabel(seat.label), `${layout.id} ${seat.label}`).toBe(false);
        expect(seat.label).not.toMatch(/^\d+[A-F]$/);
      }
    }
  });

  it("builds Second Sitting as 3+3 with WS/M/A tags and seats 1-6 per row", () => {
    const layout = TRAIN_LAYOUTS.find((item) => item.id === "2s")!;
    expect(layout.rows).toBeGreaterThanOrEqual(12);
    expect(layout.aisleAfter).toEqual([2]);
    const row1 = layout.seats.filter((seat) => seat.row === 1);
    expect(row1.map((seat) => seat.label)).toEqual(["1 WS", "2 M", "3 A", "4 A", "5 M", "6 WS"]);
    const row2 = layout.seats.filter((seat) => seat.row === 2);
    expect(row2.map((seat) => seat.number)).toEqual(["7", "8", "9", "10", "11", "12"]);
    expect(layout.seats).toHaveLength(layout.rows * 6);
  });

  it("builds Chair Car and Executive Chair Car with IRCTC numbers", () => {
    const cc = TRAIN_LAYOUTS.find((item) => item.id === "cc")!;
    expect(cc.seats.filter((seat) => seat.row === 1).map((seat) => seat.label)).toEqual([
      "1 WS",
      "2 M",
      "3 A",
      "4 A",
      "5 WS",
    ]);
    const ec = TRAIN_LAYOUTS.find((item) => item.id === "ec")!;
    expect(ec.seats.filter((seat) => seat.row === 1).map((seat) => seat.label)).toEqual(["1 WS", "2 A", "3 A", "4 WS"]);
    expect(TRAIN_LAYOUTS.find((item) => item.id === "vb")?.aisleAfter).toEqual([2]);
    expect(TRAIN_LAYOUTS.find((item) => item.id === "shatabdi")?.aisleAfter).toEqual([2]);
    expect(TRAIN_LAYOUTS.find((item) => item.id === "vb-ec")?.aisleAfter).toEqual([1]);
  });

  it("uses 8-berth bays for SL and 3A", () => {
    for (const id of ["sl", "3a"]) {
      const layout = TRAIN_LAYOUTS.find((item) => item.id === id)!;
      expect(layout.render).toBe("sleeper-bay");
      expect(layout.rows).toBe(9);
      expect(layout.seats).toHaveLength(72);
      const bay1 = layout.seats.filter((seat) => seat.bay === 1);
      expect(bay1.map((seat) => seat.label)).toEqual(["1 LB", "2 MB", "3 UB", "4 LB", "5 MB", "6 UB", "7 SL", "8 SU"]);
      expect(bay1.some((seat) => seat.tag === "MB")).toBe(true);
    }
  });

  it("uses 9-berth bays with side-middle for 3E", () => {
    const layout = TRAIN_LAYOUTS.find((item) => item.id === "3e")!;
    expect(layout.render).toBe("sleeper-bay");
    expect(layout.rows).toBe(9);
    expect(layout.seats).toHaveLength(81);
    const bay1 = layout.seats.filter((seat) => seat.bay === 1);
    expect(bay1.map((seat) => seat.label)).toEqual(["1 LB", "2 MB", "3 UB", "4 LB", "5 MB", "6 UB", "7 SL", "8 SM", "9 SU"]);
    expect(bay1.find((seat) => seat.tag === "SM")?.window).toBe(false);
  });

  it("uses 6-berth bays for 2A with no middle berth", () => {
    const layout = TRAIN_LAYOUTS.find((item) => item.id === "2a")!;
    expect(layout.seats).toHaveLength(54);
    const bay1 = layout.seats.filter((seat) => seat.bay === 1);
    expect(bay1.map((seat) => seat.label)).toEqual(["1 LB", "2 UB", "3 LB", "4 UB", "5 SL", "6 SU"]);
    expect(layout.seats.some((seat) => seat.tag === "MB")).toBe(false);
  });

  it("uses coupe and cabin blocks for AC First Class", () => {
    const layout = TRAIN_LAYOUTS.find((item) => item.id === "1a")!;
    expect(layout.render).toBe("first-class");
    expect(layout.seats.filter((seat) => seat.group === "coupe-A").map((seat) => seat.label)).toEqual(["1 LB", "2 UB"]);
    expect(layout.seats.filter((seat) => seat.group === "cabin-B").map((seat) => seat.label)).toEqual([
      "3 LB",
      "4 UB",
      "5 LB",
      "6 UB",
    ]);
  });
});

describe("bus and flight aisle layouts", () => {
  it("numbers seater buses as W/A with a 2+2 aisle", () => {
    const layout = BUS_LAYOUTS.find((item) => item.id === "seater-2-2")!;
    expect(layout.aisleAfter).toEqual([1]);
    expect(layout.seats.filter((seat) => seat.row === 1).map((seat) => seat.label)).toEqual(["1 W", "2 A", "3 A", "4 W"]);
  });

  it("keeps sleeper buses on 1+2 with lower and upper decks", () => {
    const layout = BUS_LAYOUTS.find((item) => item.id === "sleeper-ac")!;
    expect(layout.render).toBe("sleeper-bus");
    expect(layout.seats.some((seat) => seat.deck === "lower")).toBe(true);
    expect(layout.seats.some((seat) => seat.deck === "upper")).toBe(true);
  });

  it("keeps flight lettering with aisle columns", () => {
    const a320 = FLIGHT_LAYOUTS.find((item) => item.id === "a320")!;
    expect(a320.seats.filter((seat) => seat.row === 1).map((seat) => seat.label)).toEqual(["1A", "1B", "1C", "1D", "1E", "1F"]);
    expect(a320.aisleAfter).toEqual([2]);
    const atr = FLIGHT_LAYOUTS.find((item) => item.id === "atr")!;
    expect(atr.seats.filter((seat) => seat.row === 1).map((seat) => seat.label)).toEqual(["1A", "1B", "1C", "1D"]);
    const wide = FLIGHT_LAYOUTS.find((item) => item.id === "b787")!;
    expect(wide.seats.filter((seat) => seat.row === 1).map((seat) => seat.label)).toEqual([
      "1A",
      "1B",
      "1C",
      "1D",
      "1E",
      "1F",
      "1G",
      "1H",
      "1J",
    ]);
    expect(wide.aisleAfter).toEqual([2, 6]);
  });
});

describe("family planner", () => {
  it("highlights contiguous seats in the same row or bay for 1-6 travellers", () => {
    for (const layout of [...layoutsForMode("train"), ...layoutsForMode("bus"), ...layoutsForMode("flight")]) {
      for (const count of [1, 2, 3, 4, 5, 6]) {
        const rec = recommendSeats(layout, "left", count);
        expect(rec.family.length, `${layout.id} x${count}`).toBe(count);
        const rows = new Set(rec.family.map((seat) => seat.row));
        if (layout.render !== "sleeper-bus") {
          expect(rows.size, `${layout.id} family rows`).toBeLessThanOrEqual(count <= 4 ? 1 : 2);
        }
        if (layout.render === "sleeper-bay" && count <= 3) {
          const leftGroups = new Set(rec.family.map((seat) => seat.group));
          expect(leftGroups.has("side") && [...leftGroups].some((group) => group !== "side"), `${layout.id} mixed cabin/side`).toBe(
            false,
          );
          const right = recommendSeats(layout, "right", count);
          const rightGroups = new Set(right.family.map((seat) => seat.group));
          expect(
            rightGroups.has("side") && [...rightGroups].some((group) => group !== "side"),
            `${layout.id} right mixed cabin/side`,
          ).toBe(false);
        }
      }
    }
  });
});
