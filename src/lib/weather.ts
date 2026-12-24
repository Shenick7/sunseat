export const OPEN_METEO_ORIGIN = "https://api.open-meteo.com";
export const WEATHER_CACHE_TTL_MS = 45 * 60 * 1000;
export const WEATHER_TIMEOUT_MS = 8000;
export const WEATHER_CACHE_PREFIX = "sunseat.weather.v1.";

export interface HourlyWeather {
  timeUtc: string;
  cloudCoverPct: number | null;
  temperatureC: number | null;
  uvIndex: number | null;
  precipProbPct: number | null;
  visibilityM: number | null;
  weatherCode: number | null;
}

export interface WeatherForecast {
  latitude: number;
  longitude: number;
  fetchedAt: number;
  timezone: string;
  hours: HourlyWeather[];
  source: "open-meteo";
}

export type WeatherStatus = "idle" | "loading" | "ready" | "cached" | "offline" | "unavailable" | "out-of-range";

export interface WeatherState {
  status: WeatherStatus;
  forecast: WeatherForecast | null;
  notice: string;
  freshnessLabel: string | null;
}

interface CacheEntry {
  savedAt: number;
  forecast: WeatherForecast;
}

const memoryCache = new Map<string, CacheEntry>();

export function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

export function midpoint(a: { lat: number; lon: number }, b: { lat: number; lon: number }): { lat: number; lon: number } {
  // Great-circle midpoint (naive averaging breaks across the antimeridian).
  const rad = Math.PI / 180;
  const lat1 = a.lat * rad, lat2 = b.lat * rad, dLon = (b.lon - a.lon) * rad;
  const bx = Math.cos(lat2) * Math.cos(dLon), by = Math.cos(lat2) * Math.sin(dLon);
  const lat = Math.atan2(Math.sin(lat1) + Math.sin(lat2), Math.hypot(Math.cos(lat1) + bx, by));
  const lon = a.lon * rad + Math.atan2(by, Math.cos(lat1) + bx);
  return { lat: roundCoord(lat / rad), lon: roundCoord(((lon / rad + 540) % 360) - 180) };
}

export function weatherCacheKey(lat: number, lon: number): string {
  return `${WEATHER_CACHE_PREFIX}${roundCoord(lat).toFixed(2)},${roundCoord(lon).toFixed(2)}`;
}

export function weatherCodeLabel(code: number | null): string {
  if (code == null) return "Unknown";
  if (code === 0) return "Clear sky";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code >= 85 && code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return `Weather code ${code}`;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function parseOpenMeteo(payload: unknown, fetchedAt = Date.now()): WeatherForecast | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as {
    latitude?: unknown;
    longitude?: unknown;
    timezone?: unknown;
    hourly?: {
      time?: unknown;
      cloud_cover?: unknown;
      temperature_2m?: unknown;
      uv_index?: unknown;
      precipitation_probability?: unknown;
      visibility?: unknown;
      weather_code?: unknown;
    };
  };
  const hourly = data.hourly;
  if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) return null;
  const hours: HourlyWeather[] = hourly.time.map((time, index) => ({
    timeUtc: String(time),
    cloudCoverPct: Array.isArray(hourly.cloud_cover) ? asNumber(hourly.cloud_cover[index]) : null,
    temperatureC: Array.isArray(hourly.temperature_2m) ? asNumber(hourly.temperature_2m[index]) : null,
    uvIndex: Array.isArray(hourly.uv_index) ? asNumber(hourly.uv_index[index]) : null,
    precipProbPct: Array.isArray(hourly.precipitation_probability) ? asNumber(hourly.precipitation_probability[index]) : null,
    visibilityM: Array.isArray(hourly.visibility) ? asNumber(hourly.visibility[index]) : null,
    weatherCode: Array.isArray(hourly.weather_code) ? asNumber(hourly.weather_code[index]) : null,
  }));
  return {
    latitude: asNumber(data.latitude) ?? 0,
    longitude: asNumber(data.longitude) ?? 0,
    fetchedAt,
    timezone: typeof data.timezone === "string" ? data.timezone : "UTC",
    hours,
    source: "open-meteo",
  };
}

function readStorage(key: string): CacheEntry | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (!parsed?.forecast?.hours?.length || typeof parsed.savedAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStorage(key: string, entry: CacheEntry) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Quota or private mode — memory cache still works.
  }
}

export function readCachedForecast(lat: number, lon: number, now = Date.now()): WeatherForecast | null {
  const key = weatherCacheKey(lat, lon);
  const memory = memoryCache.get(key);
  if (memory && now - memory.savedAt <= WEATHER_CACHE_TTL_MS) return memory.forecast;
  const stored = readStorage(key);
  if (stored && now - stored.savedAt <= WEATHER_CACHE_TTL_MS) {
    memoryCache.set(key, stored);
    return stored.forecast;
  }
  return stored?.forecast ?? memory?.forecast ?? null;
}

export function writeCachedForecast(forecast: WeatherForecast) {
  const key = weatherCacheKey(forecast.latitude, forecast.longitude);
  const entry = { savedAt: forecast.fetchedAt, forecast };
  memoryCache.set(key, entry);
  writeStorage(key, entry);
}

export function clearWeatherCache() {
  memoryCache.clear();
}

export function nearestHour(forecast: WeatherForecast, utc: Date): HourlyWeather | null {
  if (forecast.hours.length === 0) return null;
  const target = utc.getTime();
  let best = forecast.hours[0];
  let bestDelta = Math.abs(Date.parse(best.timeUtc.endsWith("Z") ? best.timeUtc : `${best.timeUtc}Z`) - target);
  for (const hour of forecast.hours) {
    const stamp = hour.timeUtc.endsWith("Z") ? hour.timeUtc : `${hour.timeUtc}Z`;
    const delta = Math.abs(Date.parse(stamp) - target);
    if (delta < bestDelta) {
      best = hour;
      bestDelta = delta;
    }
  }
  if (bestDelta > 90 * 60 * 1000) return null;
  return best;
}

export function hoursInWindow(forecast: WeatherForecast, start: Date, end: Date): HourlyWeather[] {
  const from = start.getTime() - 30 * 60 * 1000;
  const to = end.getTime() + 30 * 60 * 1000;
  return forecast.hours.filter((hour) => {
    const stamp = hour.timeUtc.endsWith("Z") ? hour.timeUtc : `${hour.timeUtc}Z`;
    const ms = Date.parse(stamp);
    return ms >= from && ms <= to;
  });
}

export interface JourneyWeatherSummary {
  hours: HourlyWeather[];
  meanCloudCoverPct: number | null;
  meanTempC: number | null;
  maxUvIndex: number | null;
  maxPrecipProbPct: number | null;
  minVisibilityM: number | null;
  dominantCode: number | null;
  fogLikely: boolean;
  cloudSoftensSun: boolean;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function summariseJourneyWeather(forecast: WeatherForecast, start: Date, end: Date): JourneyWeatherSummary | null {
  const hours = hoursInWindow(forecast, start, end);
  if (hours.length === 0) return null;
  const clouds = hours.map((hour) => hour.cloudCoverPct).filter((value): value is number => value != null);
  const temps = hours.map((hour) => hour.temperatureC).filter((value): value is number => value != null);
  const uvs = hours.map((hour) => hour.uvIndex).filter((value): value is number => value != null);
  const rains = hours.map((hour) => hour.precipProbPct).filter((value): value is number => value != null);
  const vis = hours.map((hour) => hour.visibilityM).filter((value): value is number => value != null);
  const codes = hours.map((hour) => hour.weatherCode).filter((value): value is number => value != null);
  const meanCloud = mean(clouds);
  const minVis = vis.length ? Math.min(...vis) : null;
  const fogLikely = hours.some((hour) => hour.weatherCode === 45 || hour.weatherCode === 48) || (minVis != null && minVis < 1000);
  return {
    hours,
    meanCloudCoverPct: meanCloud,
    meanTempC: mean(temps),
    maxUvIndex: uvs.length ? Math.max(...uvs) : null,
    maxPrecipProbPct: rains.length ? Math.max(...rains) : null,
    minVisibilityM: minVis,
    dominantCode: codes.length ? [...new Set(codes)].sort((x,y)=>codes.filter(c=>c===y).length-codes.filter(c=>c===x).length)[0] : null,
    fogLikely,
    cloudSoftensSun: meanCloud != null && meanCloud >= 60,
  };
}

export function forecastCoversJourney(forecast: WeatherForecast, start: Date, end: Date): boolean {
  return hoursInWindow(forecast, start, end).length > 0;
}

export function freshnessLabel(fetchedAt: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - fetchedAt) / 60000));
  if (minutes < 1) return "Forecast fetched just now";
  if (minutes === 1) return "Forecast fetched 1 minute ago";
  if (minutes < 60) return `Forecast fetched ${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? "Forecast fetched 1 hour ago" : `Forecast fetched ${hours} hours ago`;
}

export function buildForecastUrl(lat: number, lon: number): string {
  const params = new URLSearchParams({
    latitude: String(roundCoord(lat)),
    longitude: String(roundCoord(lon)),
    hourly: "cloud_cover,temperature_2m,uv_index,precipitation_probability,visibility,weather_code",
    timezone: "UTC",
    forecast_days: "16",
  });
  return `${OPEN_METEO_ORIGIN}/v1/forecast?${params.toString()}`;
}

export async function fetchOpenMeteo(
  lat: number,
  lon: number,
  options: { timeoutMs?: number; fetchImpl?: typeof fetch; now?: number } = {},
): Promise<WeatherForecast> {
  const timeoutMs = options.timeoutMs ?? WEATHER_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(buildForecastUrl(lat, lon), {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`Open-Meteo returned ${response.status}`);
    }
    const payload: unknown = await response.json();
    const forecast = parseOpenMeteo(payload, options.now ?? Date.now());
    if (!forecast) throw new Error("Open-Meteo response was incomplete");
    forecast.latitude = roundCoord(lat);
    forecast.longitude = roundCoord(lon);
    writeCachedForecast(forecast);
    return forecast;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadJourneyWeather(input: {
  origin: { lat: number; lon: number };
  destination: { lat: number; lon: number };
  start: Date;
  end: Date;
  online?: boolean;
  fetchImpl?: typeof fetch;
  now?: number;
}): Promise<WeatherState> {
  const point = midpoint(input.origin, input.destination);
  const now = input.now ?? Date.now();
  const cached = readCachedForecast(point.lat, point.lon, now);
  const online = input.online ?? (typeof navigator === "undefined" ? true : navigator.onLine);

  if (!online) {
    if (cached && forecastCoversJourney(cached, input.start, input.end)) {
      return {
        status: "cached",
        forecast: cached,
        notice: "Offline — showing a cached Open-Meteo forecast. Astronomical sun geometry is unchanged.",
        freshnessLabel: freshnessLabel(cached.fetchedAt, now),
      };
    }
    return {
      status: "offline",
      forecast: null,
      notice: "Offline — weather needs internet. SunSeat is using pure astronomical mode.",
      freshnessLabel: null,
    };
  }

  if (cached && now - cached.fetchedAt <= WEATHER_CACHE_TTL_MS && forecastCoversJourney(cached, input.start, input.end)) {
    return {
      status: "cached",
      forecast: cached,
      notice: "Using a cached Open-Meteo forecast for the route midpoint.",
      freshnessLabel: freshnessLabel(cached.fetchedAt, now),
    };
  }

  try {
    const forecast = await fetchOpenMeteo(point.lat, point.lon, { fetchImpl: input.fetchImpl, now });
    if (!forecastCoversJourney(forecast, input.start, input.end)) {
      return {
        status: "out-of-range",
        forecast,
        notice: "This date is outside the Open-Meteo forecast window. SunSeat is using pure astronomical mode.",
        freshnessLabel: freshnessLabel(forecast.fetchedAt, now),
      };
    }
    return {
      status: "ready",
      forecast,
      notice: "Weather-adjusted context from Open-Meteo. Clouds can soften direct sun without moving the sun.",
      freshnessLabel: freshnessLabel(forecast.fetchedAt, now),
    };
  } catch {
    if (cached && forecastCoversJourney(cached, input.start, input.end)) {
      return {
        status: "cached",
        forecast: cached,
        notice: "Weather request failed. Showing a cached forecast. Astronomical sun geometry is unchanged.",
        freshnessLabel: freshnessLabel(cached.fetchedAt, now),
      };
    }
    return {
      status: "unavailable",
      forecast: null,
      notice: "Weather is unavailable right now. SunSeat is using pure astronomical mode.",
      freshnessLabel: null,
    };
  }
}
