const EARTH_RADIUS_KM = 6371;
const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export interface LatLon {
  lat: number;
  lon: number;
}

export function toRad(deg: number): number {
  return deg * DEG;
}

export function toDeg(rad: number): number {
  return rad * RAD;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeDegrees(deg: number): number {
  const wrapped = deg % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/** Signed smallest difference, in degrees, from `from` to `to`, in (-180, 180]. */
export function angleDelta(from: number, to: number): number {
  let delta = normalizeDegrees(to) - normalizeDegrees(from);
  if (delta > 180) delta -= 360;
  if (delta <= -180) delta += 360;
  return delta;
}

export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial great-circle bearing from `a` to `b`, degrees clockwise from north. */
export function bearingDegrees(a: LatLon, b: LatLon): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLon = toRad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return normalizeDegrees(toDeg(Math.atan2(y, x)));
}

/** Point at fraction `f` (0–1) along the great circle from `a` to `b`. */
export function interpolateGreatCircle(a: LatLon, b: LatLon, f: number): LatLon {
  const t = clamp(f, 0, 1);
  if (t === 0) return { lat: a.lat, lon: a.lon };
  if (t === 1) return { lat: b.lat, lon: b.lon };

  const lat1 = toRad(a.lat);
  const lon1 = toRad(a.lon);
  const lat2 = toRad(b.lat);
  const lon2 = toRad(b.lon);
  const d =
    2 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin((lat2 - lat1) / 2) ** 2 +
            Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2,
        ),
      ),
    );

  if (d < 1e-9) return { lat: a.lat, lon: a.lon };

  const A = Math.sin((1 - t) * d) / Math.sin(d);
  const B = Math.sin(t * d) / Math.sin(d);
  const x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
  const y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
  const z = A * Math.sin(lat1) + B * Math.sin(lat2);
  return {
    lat: toDeg(Math.atan2(z, Math.sqrt(x * x + y * y))),
    lon: toDeg(Math.atan2(y, x)),
  };
}

export interface PathPoint extends LatLon {
  label?: string;
}

export interface SampledPath {
  points: PathPoint[];
  cumulativeKm: number[];
  totalKm: number;
}

export function buildPath(waypoints: PathPoint[]): SampledPath {
  const points = waypoints.length >= 2 ? waypoints : [...waypoints, ...waypoints];
  const cumulativeKm = [0];
  for (let i = 1; i < points.length; i += 1) {
    cumulativeKm.push(cumulativeKm[i - 1] + haversineKm(points[i - 1], points[i]));
  }
  return {
    points,
    cumulativeKm,
    totalKm: cumulativeKm[cumulativeKm.length - 1] ?? 0,
  };
}

export function pointAlongPath(path: SampledPath, fraction: number): LatLon {
  const f = clamp(fraction, 0, 1);
  if (path.points.length === 0) return { lat: 0, lon: 0 };
  if (path.totalKm <= 0) return { lat: path.points[0].lat, lon: path.points[0].lon };

  const target = f * path.totalKm;
  let i = 1;
  while (i < path.cumulativeKm.length && path.cumulativeKm[i] < target) i += 1;
  const start = path.points[i - 1];
  const end = path.points[Math.min(i, path.points.length - 1)];
  const segStart = path.cumulativeKm[i - 1];
  const segEnd = path.cumulativeKm[Math.min(i, path.cumulativeKm.length - 1)];
  const segLen = segEnd - segStart;
  const local = segLen <= 0 ? 0 : (target - segStart) / segLen;
  return interpolateGreatCircle(start, end, local);
}

export function headingAlongPath(path: SampledPath, fraction: number): number {
  const f = clamp(fraction, 0, 1);
  const ahead = Math.min(1, f + 0.004);
  const behind = Math.max(0, f - 0.004);
  const from = pointAlongPath(path, f >= 0.996 ? behind : f);
  const to = pointAlongPath(path, f >= 0.996 ? f : ahead);
  if (haversineKm(from, to) < 0.05) {
    const start = path.points[0];
    const end = path.points[path.points.length - 1];
    return bearingDegrees(start, end);
  }
  return bearingDegrees(from, to);
}
