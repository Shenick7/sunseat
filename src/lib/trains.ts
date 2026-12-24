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
      stationByCode = new Map(data.stations.map((s) => [s[0], s]));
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
  stationByCode = new Map((data?.stations ?? []).map((s) => [s[0], s]));
}

export function trainDbMeta(): TrainDbMeta | null {
  return db?.meta ?? null;
}

export function knownTrainCount(): number {
  return db?.meta.uniqueNumbers ?? 0;
}

export function stationPlace(code: string | null, fallbackName: string): Place | null {
  const station = code ? stationByCode.get(code) : undefined;
  if (!station) return null;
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
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored: { train: TrainRecord; score: number }[] = [];
  for (const train of db.trains) {
    const name = train.name.toLowerCase();
    let score = 0;
    if (train.n === q || train.n.replace(/^0+/, "") === q.replace(/^0+/, "")) score = 100;
    else if (train.n.startsWith(q)) score = 90;
    else if (name.startsWith(q)) score = 80;
    else if (name.includes(q)) score = 70;
    else if (
      train.from[1].toLowerCase().includes(q) ||
      train.to[1].toLowerCase().includes(q) ||
      train.from[0]?.toLowerCase() === q ||
      train.to[0]?.toLowerCase() === q
    )
      score = 50;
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

/** Route stops for one train, fetched on demand from trains-routes.json. */
export async function loadTrainRoute(
  train: TrainRecord,
): Promise<{ code: string | null; name: string; arr: string | null; dep: string | null; day: number | null }[]> {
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
