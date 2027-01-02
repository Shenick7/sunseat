import { isRealIsoDate } from "./time";
import type { Priority, TravelMode } from "./types";

export interface ShareTripState {
  mode: TravelMode;
  originId: string;
  destId: string;
  date: string;
  time: string;
  durationMin: number;
  priority: Priority;
  layoutId: string;
}

const MODES = new Set<TravelMode>(["train", "bus", "flight"]);
const PRIORITIES = new Set<Priority>(["shade", "views"]);

export function encodeShareParams(state: ShareTripState): URLSearchParams {
  const params = new URLSearchParams();
  params.set("mode", state.mode);
  params.set("from", state.originId);
  params.set("to", state.destId);
  params.set("date", state.date);
  params.set("time", state.time);
  params.set("dur", String(Math.round(state.durationMin)));
  params.set("pref", state.priority);
  if (state.layoutId) params.set("layout", state.layoutId);
  return params;
}

export function shareUrlFromState(
  state: ShareTripState,
  origin = typeof window === "undefined" ? "https://getsunseat.pages.dev" : window.location.origin,
  path = "/",
): string {
  const url = new URL(path, origin);
  url.search = encodeShareParams(state).toString();
  return url.toString();
}

export function parseShareParams(search: string): Partial<ShareTripState> | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (![...params.keys()].length) return null;
  const mode = params.get("mode");
  const originId = params.get("from");
  const destId = params.get("to");
  const date = params.get("date");
  const time = params.get("time");
  const duration = Number(params.get("dur"));
  const priority = params.get("pref");
  const layoutId = params.get("layout") ?? "";
  const next: Partial<ShareTripState> = {};
  if (mode && MODES.has(mode as TravelMode)) next.mode = mode as TravelMode;
  if (originId) next.originId = originId;
  if (destId) next.destId = destId;
  if (date && isRealIsoDate(date)) next.date = date;
  if (time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) next.time = time;
  if (Number.isFinite(duration) && duration >= 15 && duration <= 4320) next.durationMin = duration;
  if (priority && PRIORITIES.has(priority as Priority)) next.priority = priority as Priority;
  if (layoutId) next.layoutId = layoutId;
  return Object.keys(next).length ? next : null;
}

export function writeShareParams(state: ShareTripState) {
  if (typeof window === "undefined") return;
  const next = `${window.location.pathname}?${encodeShareParams(state).toString()}`;
  window.history.replaceState(null, "", next);
}
