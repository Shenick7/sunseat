import type { Place } from "./types";

export const METAR_ORIGIN = "https://india-intel-worker.darshancalendar.workers.dev";
export const METAR_PATH = "/v1/public/metar";
export const METAR_URL = `${METAR_ORIGIN}${METAR_PATH}`;
export const METAR_TIMEOUT_MS = 8000;
export const METAR_SOURCE_LABEL = "NOAA AviationWeather METAR";
export const METAR_SOURCE_ID = "noaa-metar";

export type AirportEnd = "departure" | "arrival";

export type MetarCondition =
  | "clear"
  | "few"
  | "partly"
  | "mostly-cloudy"
  | "overcast"
  | "mist"
  | "haze"
  | "smoke"
  | "fog"
  | "rain"
  | "drizzle"
  | "thunderstorm"
  | "snow"
  | "dust"
  | "unknown";

export interface MetarObservation {
  icao: string;
  iata: string;
  city: string;
  wxCode: string | null;
  wxLabel: string | null;
  visibKm: number | null;
  observedAtUtc: string;
  observedAtIst: string;
  rawOb: string;
}

export interface AirportConditionsHint {
  end: AirportEnd;
  iata: string;
  icao: string;
  city: string;
  condition: MetarCondition;
  conditionLabel: string;
  viewsLimited: boolean;
  observedAtUtc: string;
  observedAtIst: string;
  freshnessMinutes: number;
}

const memoryFeed = new Map<string, { savedAt: number; observations: MetarObservation[] }>();
const MEMORY_TTL_MS = 2 * 60 * 1000;

export function indianAirportIata(place: Place | null | undefined): string | null {
  if (!place || place.kind !== "airport" || place.country !== "India" || !place.code) return null;
  const code = place.code.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}

export function routeIndianAirports(origin: Place, destination: Place): { end: AirportEnd; iata: string; city: string }[] {
  const ends: { end: AirportEnd; iata: string; city: string }[] = [];
  const dep = indianAirportIata(origin);
  const arr = indianAirportIata(destination);
  if (dep) ends.push({ end: "departure", iata: dep, city: origin.city });
  if (arr && arr !== dep) ends.push({ end: "arrival", iata: arr, city: destination.city });
  return ends;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function formatObservedAtIst(isoUtc: string): string | null {
  const ms = Date.parse(isoUtc);
  if (!Number.isFinite(ms)) return null;
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(ms));
  return `${formatted} IST`;
}

export function parseMetarFeed(payload: unknown): MetarObservation[] | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as {
    source?: { id?: unknown };
    status?: unknown;
    data?: unknown;
  };
  if (data.source?.id !== METAR_SOURCE_ID) return null;
  if (data.status != null && data.status !== "ok") return null;
  if (!Array.isArray(data.data)) return null;

  const observations: MetarObservation[] = [];
  for (const row of data.data) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    const iata = asString(item.iata)?.toUpperCase() ?? "";
    const icao = asString(item.icao)?.toUpperCase() ?? "";
    const observedAtUtc = asString(item.observedAtUTC);
    const rawOb = asString(item.rawOb) ?? "";
    if (!/^[A-Z]{3}$/.test(iata) || !observedAtUtc) continue;
    const observedAtIst = formatObservedAtIst(observedAtUtc);
    if (!observedAtIst) continue;
    observations.push({
      icao,
      iata,
      city: asString(item.city) ?? iata,
      wxCode: asString(item.wxCode)?.toUpperCase() ?? null,
      wxLabel: asString(item.wxLabel),
      visibKm: asNumber(item.visibKm),
      observedAtUtc,
      observedAtIst,
      rawOb,
    });
  }
  return observations;
}

function cloudCoverFromRaw(rawOb: string): MetarCondition | null {
  const tokens = rawOb.toUpperCase().split(/\s+/);
  if (tokens.includes("CAVOK") || tokens.includes("CLR") || tokens.includes("SKC") || tokens.includes("NSC") || tokens.includes("NCD")) {
    return "clear";
  }
  if (tokens.some((token) => token.startsWith("OVC") || token.startsWith("VV"))) return "overcast";
  if (tokens.some((token) => token.startsWith("BKN"))) return "mostly-cloudy";
  if (tokens.some((token) => token.startsWith("SCT"))) return "partly";
  if (tokens.some((token) => token.startsWith("FEW"))) return "few";
  return null;
}

function weatherFromCode(code: string | null, rawOb: string): MetarCondition | null {
  const haystack = `${code ?? ""} ${rawOb}`.toUpperCase();
  if (/\bTS/.test(haystack) || code === "TS") return "thunderstorm";
  if (/\bFZFG\b|\bFG\b/.test(haystack) || code === "FG") return "fog";
  if (/\bSN\b|\bSG\b|\bPL\b/.test(haystack) || code === "SN") return "snow";
  if (/\bDZ\b/.test(haystack) || code === "DZ") return "drizzle";
  if (/\bRA\b|\bSHRA\b|\bSH\b/.test(haystack) || code === "RA") return "rain";
  if (/\bDU\b|\bSA\b|\bDS\b|\bSS\b|\bPO\b/.test(haystack) || code === "DU") return "dust";
  if (/\bFG\b/.test(haystack)) return "fog";
  if (code === "BR" || /\bBR\b/.test(haystack)) return "mist";
  if (code === "HZ" || /\bHZ\b/.test(haystack)) return "haze";
  if (code === "FU" || /\bFU\b/.test(haystack)) return "smoke";
  if (code === "CLR" || code === "SKC" || code === "CAVOK" || code === "NSC") return "clear";
  if (code === "FEW") return "few";
  if (code === "SCT") return "partly";
  if (code === "BKN") return "mostly-cloudy";
  if (code === "OVC" || code === "VV") return "overcast";
  return null;
}

export function conditionFromObservation(observation: MetarObservation): {
  condition: MetarCondition;
  conditionLabel: string;
  viewsLimited: boolean;
} {
  const weather = weatherFromCode(observation.wxCode, observation.rawOb);
  const cloud = cloudCoverFromRaw(observation.rawOb);
  const condition = weather && weather !== "clear" ? weather : (cloud ?? weather ?? "unknown");
  const viewsLimited =
    condition === "overcast" ||
    condition === "mostly-cloudy" ||
    condition === "mist" ||
    condition === "haze" ||
    condition === "smoke" ||
    condition === "fog" ||
    condition === "rain" ||
    condition === "drizzle" ||
    condition === "thunderstorm" ||
    condition === "snow" ||
    condition === "dust" ||
    (observation.visibKm != null && observation.visibKm < 5);
  const conditionLabel =
    observation.wxLabel ||
    (condition === "clear"
      ? "Clear"
      : condition === "few"
        ? "Few clouds"
        : condition === "partly"
          ? "Partly cloudy"
          : condition === "mostly-cloudy"
            ? "Mostly cloudy"
            : condition === "overcast"
              ? "Overcast"
              : "Conditions reported");
  return { condition, conditionLabel, viewsLimited };
}

export function freshnessMinutes(observedAtUtc: string, now = Date.now()): number | null {
  const ms = Date.parse(observedAtUtc);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.round((now - ms) / 60000));
}

export function hintsFromObservations(
  ends: { end: AirportEnd; iata: string; city: string }[],
  observations: MetarObservation[],
  now = Date.now(),
): AirportConditionsHint[] {
  const byIata = new Map(observations.map((item) => [item.iata, item]));
  const hints: AirportConditionsHint[] = [];
  for (const end of ends) {
    const observation = byIata.get(end.iata);
    if (!observation) continue;
    const minutes = freshnessMinutes(observation.observedAtUtc, now);
    if (minutes == null) continue;
    const mapped = conditionFromObservation(observation);
    hints.push({
      end: end.end,
      iata: observation.iata,
      icao: observation.icao,
      city: observation.city || end.city,
      condition: mapped.condition,
      conditionLabel: mapped.conditionLabel,
      viewsLimited: mapped.viewsLimited,
      observedAtUtc: observation.observedAtUtc,
      observedAtIst: observation.observedAtIst,
      freshnessMinutes: minutes,
    });
  }
  return hints;
}

export function clearMetarMemory() {
  memoryFeed.clear();
}

async function fetchMetarFeed(options: { timeoutMs?: number; fetchImpl?: typeof fetch; now?: number } = {}): Promise<MetarObservation[] | null> {
  const now = options.now ?? Date.now();
  const cached = memoryFeed.get(METAR_URL);
  if (cached && now - cached.savedAt <= MEMORY_TTL_MS) return cached.observations;

  const timeoutMs = options.timeoutMs ?? METAR_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(METAR_URL, {
      method: "GET",
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    const observations = parseMetarFeed(payload);
    if (!observations) return null;
    memoryFeed.set(METAR_URL, { savedAt: now, observations });
    return observations;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadAirportConditions(input: {
  origin: Place;
  destination: Place;
  online?: boolean;
  fetchImpl?: typeof fetch;
  now?: number;
}): Promise<AirportConditionsHint[]> {
  const ends = routeIndianAirports(input.origin, input.destination);
  if (ends.length === 0) return [];
  const online = input.online ?? (typeof navigator === "undefined" ? true : navigator.onLine);
  if (!online) return [];
  const observations = await fetchMetarFeed({ fetchImpl: input.fetchImpl, now: input.now });
  if (!observations) return [];
  return hintsFromObservations(ends, observations, input.now ?? Date.now());
}
