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
let stationByNormName = new Map<string, TrainDb["stations"][number] | null>();
let cachedStationPlaces: Place[] = [];

/**
 * Stations the source datasets lack coordinates for (newer terminals).
 * Coordinates checked 25 Dec 2026 against Wikipedia/Mapcarta (OSM):
 * SMVB 12.99962,77.64107 · NHLN 27.13086,93.70971 · GODA 24.82972,87.19316.
 */
const EXTRA_STATIONS: TrainDb["stations"] = [
  ["SMVB", "Sir M. Visvesvaraya Terminal Bengaluru", 12.99962, 77.64107, "Karnataka"],
  ["NHLN", "Naharlagun", 27.13086, 93.70971, "Arunachal Pradesh"],
  ["GODA", "Godda", 24.82972, 87.19316, "Jharkhand"],
];

/** Timetable name variants that are the same station under another name. */
const NAME_ALIASES: Record<string, string> = {
  "vasco de gama": "VSG",
  narsapur: "NS",
  kolhapur: "KOP",
  "chhatrapati shahu maharaj": "KOP",
  bengaluru: "SBC",
  "lucknow lucknow": "LJN",
  "virngana laxmibai jhansi": "VGLJ",
  "yog nagri rishikesh": "RKSH",
  "yog nagari rishikesh": "RKSH",
  paradeep: "PRDP",
  porbander: "PBR",
  nautanua: "NTV",
  "nscb itwari": "ITR",
  "chitrakoot dham karvi": "CKTD",
  smvt: "SMVB",
};

const NAME_STOPWORDS = new Set([
  "jn", "junction", "terminal", "terminus", "term", "t", "city", "central",
  "cantt", "cantonment", "shri", "sree", "sri", "station", "stn", "flag",
  "capital", "dr",
]);

export function normalizeStationName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((word) => word && !NAME_STOPWORDS.has(word))
    .join(" ");
}

function indexStations(stations: TrainDb["stations"]): void {
  const all = [...stations, ...EXTRA_STATIONS.filter((s) => !stations.some((x) => x[0] === s[0]))];
  stationByCode = new Map(all.map((s) => [s[0], s]));
  stationByName = new Map();
  stationByNormName = new Map();
  const addKey = (
    map: Map<string, TrainDb["stations"][number] | null>,
    key: string,
    station: TrainDb["stations"][number],
  ) => {
    if (!key) return;
    const existing = map.get(key);
    if (existing === undefined) {
      map.set(key, station);
    } else if (existing !== null) {
      // Duplicate names are usable only when they are the same place
      // (e.g. Dadar DR/DDR); otherwise a wrong coordinate is worse than none.
      const samePlace = Math.abs(existing[2] - station[2]) < 0.05 && Math.abs(existing[3] - station[3]) < 0.05;
      if (!samePlace) map.set(key, null);
    }
  };
  for (const station of all) {
    addKey(stationByName, station[1].trim().toLowerCase(), station);
    const norm = normalizeStationName(station[1]);
    addKey(stationByNormName, norm, station);
    addKey(stationByNormName, norm.replace(/ /g, ""), station);
  }
  for (const map of [stationByName, stationByNormName]) {
    for (const [key, value] of map) if (!value) map.delete(key);
  }
  cachedStationPlaces = all.map((station) => stationPlace(station[0], station[1])!);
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

export function stationPlace(code: string | null, fallbackName: string): Place | null {
  const norm = normalizeStationName(fallbackName);
  const aliasCode = NAME_ALIASES[norm] ?? NAME_ALIASES[norm.replace(/ bengaluru$/, "")];
  const station =
    (code ? stationByCode.get(code) : undefined) ??
    stationByCode.get(fallbackName.trim().toUpperCase()) ??
    stationByName.get(fallbackName.trim().toLowerCase()) ??
    (aliasCode ? stationByCode.get(aliasCode) : undefined) ??
    stationByNormName.get(norm) ??
    stationByNormName.get(norm.replace(/ /g, "")) ?? undefined;
  if (!station) return null;
  const [stationCode, name, lat, lon, state] = station;
  // Prefer the built-in station: it carries the city corridor key, so a
  // picked train keeps the curated route instead of a plain geodesic.
  const builtIn = getPlace(`station-${stationCode.toLowerCase()}`);
  if (builtIn) return builtIn;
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

/** Resolve a saved/shared `station-<code>` place id (needs the DB loaded). */
export function stationPlaceById(id: string): Place | null {
  const match = /^station-([a-z0-9]+)$/i.exec(id.trim());
  if (!match) return null;
  return stationPlace(match[1].toUpperCase(), match[1].toUpperCase());
}

export function trainStationPlaces(): Place[] {
  return cachedStationPlaces;
}

/** Resolve a timetable endpoint even when the code is missing or the name is a code. */
export function resolveTrainEndpoint(code: string | null, name: string): Place | null {
  const direct = stationPlace(code, name);
  if (direct) return direct;
  if (code) {
    const bundled = getPlace(`station-${code.toLowerCase()}`);
    if (bundled) return bundled;
  }
  const trimmed = name.trim();
  if (!trimmed) return null;
  return searchPlaces(trimmed, "train", 1)[0] ?? null;
}

/** Bundled place, or a train-database station restored from a share/recent id. */
export function resolvePlace(id: string): Place | undefined {
  return getPlace(id) ?? stationPlaceById(id) ?? undefined;
}

const GENERIC_TRAIN_WORDS = new Set(["express", "exp", "special", "spl", "mail", "passenger", "superfast", "sf", "fast"]);

/**
 * Short display name: Trains at a Glance prefixes names with both end
 * stations ("MGR Chennai Central KSR Bengaluru Brindavan Express"). Show
 * "Brindavan Express" when the rest is a real name; keep the full name
 * when only a generic word would be left ("Dadar Ballia Special").
 */
export function trainDisplayName(train: TrainRecord): string {
  const prefix = `${train.from[1]} ${train.to[1]} `;
  if (!train.name.startsWith(prefix)) return train.name;
  const rest = train.name.slice(prefix.length).trim();
  const words = rest.split(/\s+/).filter(Boolean);
  if (!words.length || words.every((word) => GENERIC_TRAIN_WORDS.has(word.toLowerCase().replace(/[^a-z]/g, "")))) {
    return train.name;
  }
  return rest;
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
  const probe = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  if (
    probe.getUTCFullYear() !== +match[1] ||
    probe.getUTCMonth() !== +match[2] - 1 ||
    probe.getUTCDate() !== +match[3]
  )
    return null;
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
  if (mode !== "train" || !db || !/^\d{5}$/.test(q)) return false;
  // Only a complete 5-digit number with no match is "unknown"; a 4-digit
  // prefix with listed hits must not claim the train is missing.
  return !db.trains.some((train) => train.n === q || train.n.startsWith(`${q}-`));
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
