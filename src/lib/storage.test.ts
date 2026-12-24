import { beforeEach, describe, expect, it } from "vitest";
import { loadRecentRoutes, rememberRoute, routeId } from "./storage";

function installMemoryStorage() {
  const store = new Map<string, string>();
  const memory = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, "localStorage", { value: memory, configurable: true });
}

describe("recent searches", () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  it("deduplicates the same mode and city pair even when station and city ids differ", () => {
    rememberRoute({
      mode: "train",
      originId: "station-mas",
      destId: "station-sbc",
      originLabel: "Chennai",
      destLabel: "Bengaluru",
    });
    rememberRoute({
      mode: "train",
      originId: "city-chennai",
      destId: "city-bengaluru",
      originLabel: "Chennai",
      destLabel: "Bengaluru",
    });
    const recent = loadRecentRoutes();
    expect(recent).toHaveLength(1);
    expect(recent[0]?.originLabel).toBe("Chennai");
    expect(routeId("train", "station-mas", "station-sbc")).toBe(routeId("train", "city-chennai", "city-bengaluru"));
  });
});
