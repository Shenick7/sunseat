import { getPlace, searchPlaces } from "./places";
import { compactSearch, fuzzyClose, normalizeSearch, searchTokens, tokensAllPresent } from "./searchText";
import type { Place, TravelMode } from "./types";

/**
 * Real train database, lazy-loaded from /data/trains-index.json
 * (rebuild with scripts/update-trains.py — sources and licences are in the
 * file's meta). src 0 = Indian Railways Trains at a Glance 2026 (official,
 * main halts, 3,486 numbers); src 1 = datameet/railways archived ~2016
 * (CC0) supplement, route reference only — its times are never auto-filled.
 * No train, time or stop in here is invented or estimated.
 */
export interface TrainRecord {
  n: string;
  name: string;
  src: 0 | 1;
  days: string | null; // Mon..Sun mask, e.g. "1111100"
  classes: string[] | null;
  valid: { from: string; to: string } | null; // seasonal (monsoon) window MM-DD
  dep: string | null;
  arr: string | null;
  dur: number | null;
  from: [string | null, string];
  to: [string | null, string];
  halts: number;
}

export interface TrainDbMeta {
  uniqueNumbers: number;
  note: string;
  sources: { id: number; label: string; asOf: string; url: string; trains: number }[];
}

interface TrainDb {
  meta: TrainDbMeta;
  stations: [string, string, number, number, string | null][];
  trains: TrainRecord[];
}

let db: TrainDb | null = null;
let loading: Promise<TrainDb> | null = null;
let stationByCode = new Map<string, TrainDb["stations"][number]>();
let stationByName = new Map<string, TrainDb["stations"][number] | null>();
let stationByCompactName = new Map<string, TrainDb["stations"][number] | null>();
let cachedStationPlaces: Place[] = [];

function compactStationName(name: string): string {
  return compactSearch(name.replace(/\(.*?\)/g, " ").replace(/\b(jn|jnc|junction|terminus)\b/gi, " "));
}

const ENDPOINT_ALIASES: Record<string, string> = {
  ynrk: "RKSH",
  dadn: "DADN",
  porbander: "PBR",
  "yog nagri rishikesh": "RKSH",
  "yog nagari rishikesh": "RKSH",
  "virngana laxmi bai jhansi": "VGLJ",
  "virngana laxmbai jhansi": "VGLJ",
  "nscb itwari": "ITR",
  pataliputra: "PPTA",
  "bhadrachallam road": "BDCR",
  "shri chhatrapati shahu maharaj t": "KOP",
  "chattrpati shahu maharaj t": "KOP",
  "lucknow jn ner": "LJN",
};

function rememberStationName(
  map: Map<string, TrainDb["stations"][number] | null>,
  key: string,
  station: TrainDb["stations"][number],
): void {
  if (!key) return;
  const existing = map.get(key);
  if (existing === undefined) {
    map.set(key, station);
  } else if (existing !== null) {
    const samePlace = Math.abs(existing[2] - station[2]) < 0.02 && Math.abs(existing[3] - station[3]) < 0.02;
    if (!samePlace) map.set(key, null);
  }
}

function indexStations(stations: TrainDb["stations"]): void {
  stationByCode = new Map(stations.map((s) => [s[0], s]));
  stationByName = new Map();
  stationByCompactName = new Map();
  for (const station of stations) {
    rememberStationName(stationByName, station[1].trim().toLowerCase(), station);
    rememberStationName(stationByCompactName, compactStationName(station[1]), station);
  }
  for (const [key, value] of stationByName) if (!value) stationByName.delete(key);
  for (const [key, value] of stationByCompactName) if (!value) stationByCompactName.delete(key);
  cachedStationPlaces = stations.map((station) => placeFromStation(station, station[1]));
}

export function trainDbLoaded(): boolean {
  return db !== null;
}

export function loadTrainDb(): Promise<TrainDb> {
  if (db) return Promise.resolve(db);
  loading ??= Promise.all([
    fetch("/data/trains-index.json").then((r) => {
      if (!r.ok) throw new Error(`trains-index ${r.status}`);
      return r.json() as Promise<Omit<TrainDb, "trains">>;
    }),
    ...("0123456789".split("").map((digit) =>
      fetch(`/data/trains-${digit}.json`).then((r) => {
        if (!r.ok) throw new Error(`trains-${digit} ${r.status}`);
        return r.json() as Promise<TrainRecord[]>;
      }),
    )),
  ]).then(([index, ...chunks]) => ({ ...index, trains: chunks.flat() }))
    .then((data) => {
      db = data;
      indexStations(data.stations);
      return data;
    })
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

/** Test hook: inject a parsed database without fetching. */
export function setTrainDbForTest(data: TrainDb | null): void {
  db = data;
  loading = null;
  indexStations(data?.stations ?? []);
}

export function trainDbMeta(): TrainDbMeta | null {
  return db?.meta ?? null;
}

export function knownTrainCount(): number {
  return db?.meta.uniqueNumbers ?? 0;
}

function placeFromStation(station: TrainDb["stations"][number], fallbackName: string): Place {
  const [stationCode, name, lat, lon, state] = station;
  return {
    id: `station-${stationCode.toLowerCase()}`,
    name: name || fallbackName,
    label: `${name || fallbackName} (${stationCode})`,
    city: name || fallbackName,
    region: state ?? "India",
    country: "India",
    kind: "station",
    code: stationCode,
    lat,
    lon,
    tz: "Asia/Kolkata",
    corridorKey: stationCode.toLowerCase(),
    aliases: [stationCode],
    modes: ["train", "bus"],
  };
}

export function stationPlace(code: string | null, fallbackName: string): Place | null {
  const station =
    (code ? stationByCode.get(code) : undefined) ??
    stationByName.get(fallbackName.trim().toLowerCase()) ?? undefined;
  if (!station) return null;
  return placeFromStation(station, fallbackName);
}

export function trainStationPlaces(): Place[] {
  return cachedStationPlaces;
}

function looksLikeStationCode(value: string): boolean {
  return /^[A-Z0-9]{1,5}$/.test(value.trim());
}

/** Resolve a timetable endpoint even when the code is missing or the name is a code. */
export function resolveTrainEndpoint(code: string | null, name: string): Place | null {
  const trimmed = name.trim();
  const direct = stationPlace(code, trimmed);
  if (direct) return direct;
  if (!code && looksLikeStationCode(trimmed)) {
    const byCode = stationPlace(trimmed.toUpperCase(), trimmed);
    if (byCode) return byCode;
  }
  if (code) {
    const bundled = getPlace(`station-${code.toLowerCase()}`);
    if (bundled) return bundled;
  }
  const compact = compactStationName(trimmed);
  const aliasCode = ENDPOINT_ALIASES[normalizeSearch(trimmed)] ?? ENDPOINT_ALIASES[compact];
  if (aliasCode) {
    const aliased = stationPlace(aliasCode, trimmed) ?? getPlace(`station-${aliasCode.toLowerCase()}`);
    if (aliased) return aliased;
  }
  const byCompact = compact ? stationByCompactName.get(compact) : undefined;
  if (byCompact) return placeFromStation(byCompact, trimmed);
  if (trimmed) {
    const hit = searchPlaces(trimmed, "train", 1)[0];
    if (hit) return hit;
    const tokens = trimmed.split(/[^A-Za-z0-9]+/).filter((token) => token.length >= 5);
    for (const token of tokens) {
      const tokenHit = searchPlaces(token, "train", 1)[0];
      if (tokenHit) return tokenHit;
    }
  }
  return null;
}

/** Bundled place, or a train-database station restored from a share/recent id. */
export function resolvePlace(id: string): Place | undefined {
  const bundled = getPlace(id);
  if (bundled) return bundled;
  if (!id.startsWith("station-")) return undefined;
  return stationPlace(id.slice("station-".length).toUpperCase(), "") ?? undefined;
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function daysLabel(train: TrainRecord): string | null {
  if (!train.days) return null;
  if (train.days === "1111111") return "Daily";
  return DAY_NAMES.filter((_, i) => train.days?.[i] === "1").join(" ");
}

/** Does the train run on this ISO date (and inside its seasonal window)? */
export function runsOn(train: TrainRecord, isoDate: string): boolean | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  if (train.valid) {
    const md = `${match[2]}-${match[3]}`;
    const { from, to } = train.valid;
    const inside = from <= to ? md >= from && md <= to : md >= from || md <= to;
    if (!inside) return false;
  }
  if (!train.days) return null;
  const weekday = (new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])).getUTCDay() + 6) % 7;
  return train.days[weekday] === "1";
}

export function searchTrains(query: string, limit = 8): TrainRecord[] {
  if (!db) return [];
  const q = normalizeSearch(query);
  if (!q) return [];
  const compactQ = compactSearch(query);
  const tokens = searchTokens(query);
  const scored: { train: TrainRecord; score: number }[] = [];
  for (const train of db.trains) {
    const name = normalizeSearch(train.name);
    const compactName = compactSearch(train.name);
    const fromName = normalizeSearch(train.from[1]);
    const toName = normalizeSearch(train.to[1]);
    const haystack = `${train.n} ${name} ${fromName} ${toName} ${train.from[0] ?? ""} ${train.to[0] ?? ""}`;
    let score = 0;
    if (train.n === q || train.n.replace(/^0+/, "") === q.replace(/^0+/, "")) score = 100;
    else if (train.n.startsWith(q)) score = 90;
    else if (name.startsWith(q) || compactName.startsWith(compactQ)) score = 80;
    else if (name.includes(q) || (compactQ.length >= 4 && compactName.includes(compactQ))) score = 70;
    else if (tokensAllPresent(haystack, query)) score = 66;
    else if (
      fromName.includes(q) ||
      toName.includes(q) ||
      train.from[0]?.toLowerCase() === q ||
      train.to[0]?.toLowerCase() === q
    )
      score = 50;
    else if (tokens.length === 1 && (fuzzyClose(compactQ, compactName) || name.split(" ").some((part) => fuzzyClose(compactQ, compactSearch(part)))))
      score = 44;
    if (score > 0) scored.push({ train, score: score + (train.src === 0 ? 2 : 0) });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.train.n.localeCompare(b.train.n))
    .slice(0, limit)
    .map((item) => item.train);
}

export function isUnknownTrainNumber(query: string, mode: TravelMode): boolean {
  const q = query.trim();
  if (mode !== "train" || !db || !/^\d{4,5}$/.test(q)) return false;
  return !db.trains.some((train) => train.n === q.padStart(5, "0") || train.n === q);
}

export interface TrainStop {
  code: string | null;
  name: string;
  arr: string | null;
  dep: string | null;
  day: number | null;
}

export interface TrainSegmentTiming {
  dep: string;
  arr: string;
  durationMin: number;
  /** Days after the train's origin-departure date that boarding falls on. */
  boardingDayOffset: number;
}

function clockMinutes(value: string | null): number | null {
  const match = value ? /^(\d{1,2}):(\d{2})$/.exec(value) : null;
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes < 1440 ? minutes : null;
}

/**
 * Absolute timetable minutes for each stop. Explicit day numbers win;
 * stops without one (common in Trains at a Glance) roll to the next day
 * when their clock time goes backwards. Null when a stop has no time.
 */
export function stopAbsoluteMinutes(route: TrainStop[]): (number | null)[] {
  const absolute: (number | null)[] = [];
  let previous: number | null = null;
  for (const stop of route) {
    const clock = clockMinutes(stop.dep ?? stop.arr);
    if (clock === null) {
      absolute.push(null);
      continue;
    }
    let value: number;
    if (stop.day && stop.day >= 1) {
      value = (stop.day - 1) * 1440 + clock;
      // A boarding departure can be after midnight while its arrival was
      // dated the previous day; never let the sequence go backwards.
      if (previous !== null && value < previous && previous - value > 720) value += 1440;
    } else if (previous === null) {
      value = clock;
    } else {
      value = Math.floor(previous / 1440) * 1440 + clock;
      if (value < previous) value += 1440;
    }
    absolute.push(value);
    previous = value;
  }
  return absolute;
}

/** Real timetable timing for boarding at one stop and alighting at a later one. */
export function trainSegmentTiming(
  route: TrainStop[],
  boardingIndex: number,
  alightingIndex: number,
): TrainSegmentTiming | null {
  if (boardingIndex < 0 || alightingIndex <= boardingIndex || alightingIndex >= route.length) return null;
  const boarding = route[boardingIndex];
  const alighting = route[alightingIndex];
  const dep = boarding.dep ?? boarding.arr;
  const arr = alighting.arr ?? alighting.dep;
  if (!dep || !arr) return null;
  const absolute = stopAbsoluteMinutes(route);
  const start = absolute[boardingIndex];
  const first = absolute.find((value) => value !== null) ?? null;
  const alightingAbsolute = absolute[alightingIndex];
  const arrClock = clockMinutes(arr);
  const depClock = clockMinutes(alighting.dep);
  if (start === null || first === null || alightingAbsolute === null || arrClock === null) return null;
  // The sequence above is anchored on departure clocks; step back from the
  // alighting departure to its arrival (handles arrival before midnight,
  // departure after).
  const end =
    depClock === null
      ? alightingAbsolute
      : alightingAbsolute - ((depClock - arrClock + 1440) % 1440);
  const durationMin = end - start;
  if (durationMin <= 0 || durationMin > 4320) return null;
  return {
    dep,
    arr,
    durationMin,
    boardingDayOffset: Math.floor(start / 1440) - Math.floor(first / 1440),
  };
}

/** Place for a route stop, or null when its coordinates are not in the database. */
export function trainStopPlace(stop: TrainStop): Place | null {
  return stationPlace(stop.code, stop.name);
}

/** Route stops for one train, fetched on demand from trains-routes.json. */
export async function loadTrainRoute(train: TrainRecord): Promise<TrainStop[]> {
  const response = await fetch(`/data/trains-routes-${train.n.slice(0, 2)}.json`);
  if (!response.ok) throw new Error(`trains-routes ${response.status}`);
  const routes = (await response.json()) as Record<string, string>;
  const key = `${train.n}|${train.src}|${train.valid?.from ?? ""}`;
  const raw = routes[key];
  if (!raw) return [];
  return raw.split(";").map((part) => {
    const [code, name, arr, dep, day] = part.split(",");
    return {
      code: code || null,
      name: name || (code ? (stationByCode.get(code)?.[1] ?? code) : ""),
      arr: arr || null,
      dep: dep || null,
      day: day ? Number(day) : null,
    };
  });
}
