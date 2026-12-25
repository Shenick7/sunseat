import { resolvePlace } from "./trains";
import type { TravelMode } from "./types";

export interface SavedRoute {
  id: string;
  mode: TravelMode;
  originId: string;
  destId: string;
  originLabel: string;
  destLabel: string;
  savedAt: number;
}

const RECENT_KEY = "sunseat.recent.v1";
const FAV_KEY = "sunseat.favourites.v1";
const MAX_RECENT = 8;
const MAX_FAV = 12;

function readList(key: string): SavedRoute[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedRoute[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, 64)
      .filter(
        (i) =>
          i &&
          typeof i.originId === "string" &&
          typeof i.destId === "string" &&
          typeof i.originLabel === "string" &&
          typeof i.destLabel === "string" &&
          ["train", "bus", "flight"].includes(i.mode),
      )
      .map((i) => ({ ...i, savedAt: Number.isFinite(i.savedAt) ? i.savedAt : 0 }));
  } catch {
    return [];
  }
}

function writeList(key: string, items: SavedRoute[]) {
  if (typeof localStorage === "undefined") return;
  try { localStorage.setItem(key, JSON.stringify(items)); } catch { /* optional */ }
}

function normalizePlaceId(id: string): string {
  const place = resolvePlace(id);
  if (!place) return id.trim().toLowerCase();
  return (place.corridorKey || place.city || id).trim().toLowerCase();
}

export function routeId(mode: TravelMode, originId: string, destId: string): string {
  return `${mode}|${normalizePlaceId(originId)}|${normalizePlaceId(destId)}`;
}

export function dedupeSavedRoutes(items: SavedRoute[]): SavedRoute[] {
  const seen = new Set<string>();
  const unique: SavedRoute[] = [];
  for (const item of items) {
    const key = routeId(item.mode, item.originId, item.destId);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ ...item, id: key });
  }
  return unique;
}

export function loadRecentRoutes(): SavedRoute[] {
  const items = dedupeSavedRoutes(readList(RECENT_KEY)).slice(0, MAX_RECENT);
  writeList(RECENT_KEY, items);
  return items;
}

export function loadFavouriteRoutes(): SavedRoute[] {
  const items = dedupeSavedRoutes(readList(FAV_KEY)).slice(0, MAX_FAV);
  writeList(FAV_KEY, items);
  return items;
}

export function rememberRoute(route: Omit<SavedRoute, "id" | "savedAt">): SavedRoute[] {
  const next: SavedRoute = {
    ...route,
    id: routeId(route.mode, route.originId, route.destId),
    savedAt: Date.now(),
  };
  const items = [next, ...loadRecentRoutes().filter((item) => item.id !== next.id)].slice(0, MAX_RECENT);
  writeList(RECENT_KEY, items);
  return items;
}

export function toggleFavourite(route: Omit<SavedRoute, "id" | "savedAt">): SavedRoute[] {
  const id = routeId(route.mode, route.originId, route.destId);
  const current = loadFavouriteRoutes();
  const exists = current.some((item) => item.id === id);
  const items = exists
    ? current.filter((item) => item.id !== id)
    : [{ ...route, id, savedAt: Date.now() }, ...current].slice(0, MAX_FAV);
  writeList(FAV_KEY, items);
  return items;
}

export function isFavourite(mode: TravelMode, originId: string, destId: string): boolean {
  const id = routeId(mode, originId, destId);
  return loadFavouriteRoutes().some((item) => item.id === id);
}
