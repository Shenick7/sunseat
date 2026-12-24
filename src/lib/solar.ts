import { clamp, normalizeDegrees, toDeg, toRad } from "./geo";

const DEG = Math.PI / 180;

export interface SolarPosition {
  /** Geometric elevation, degrees above the horizon. */
  elevation: number;
  /** Apparent elevation including atmospheric refraction. */
  apparentElevation: number;
  /** Azimuth, degrees clockwise from true north. */
  azimuth: number;
  declination: number;
  equationOfTimeMin: number;
  hourAngle: number;
}

function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

function julianCentury(jd: number): number {
  return (jd - 2451545) / 36525;
}

function refractionCorrection(elevation: number): number {
  if (elevation > 85) return 0;
  const tanElev = Math.tan(elevation * DEG);
  if (elevation > 5) {
    return (58.1 / tanElev - 0.07 / tanElev ** 3 + 0.000086 / tanElev ** 5) / 3600;
  }
  if (elevation > -0.575) {
    return (
      (1735 +
        elevation * (-518.2 + elevation * (103.4 + elevation * (-12.79 + elevation * 0.711)))) /
      3600
    );
  }
  return -20.774 / tanElev / 3600;
}

/**
 * NOAA / Meeus solar position.
 * Longitude is degrees east of Greenwich. The instant is an absolute UTC Date.
 */
export function solarPosition(date: Date, lat: number, lon: number): SolarPosition {
  const jd = julianDay(date);
  const t = julianCentury(jd);

  const geomMeanLong = normalizeDegrees(280.46646 + t * (36000.76983 + t * 0.0003032));
  const geomMeanAnom = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const eccent = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);

  const sunEqCtr =
    Math.sin(toRad(geomMeanAnom)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(toRad(2 * geomMeanAnom)) * (0.019993 - 0.000101 * t) +
    Math.sin(toRad(3 * geomMeanAnom)) * 0.000289;

  const sunTrueLong = geomMeanLong + sunEqCtr;
  const omega = 125.04 - 1934.136 * t;
  const sunAppLong = sunTrueLong - 0.00569 - 0.00478 * Math.sin(toRad(omega));

  const meanObliq =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliqCorr = meanObliq + 0.00256 * Math.cos(toRad(omega));

  const declination = toDeg(
    Math.asin(clamp(Math.sin(toRad(obliqCorr)) * Math.sin(toRad(sunAppLong)), -1, 1)),
  );

  const y = Math.tan(toRad(obliqCorr / 2)) ** 2;
  const equationOfTimeMin =
    4 *
    toDeg(
      y * Math.sin(2 * toRad(geomMeanLong)) -
        2 * eccent * Math.sin(toRad(geomMeanAnom)) +
        4 * eccent * y * Math.sin(toRad(geomMeanAnom)) * Math.cos(2 * toRad(geomMeanLong)) -
        0.5 * y * y * Math.sin(4 * toRad(geomMeanLong)) -
        1.25 * eccent * eccent * Math.sin(2 * toRad(geomMeanAnom)),
    );

  const utcMinutes =
    date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60 + date.getUTCMilliseconds() / 60000;
  let trueSolarTime = utcMinutes + equationOfTimeMin + 4 * lon;
  trueSolarTime = ((trueSolarTime % 1440) + 1440) % 1440;
  let hourAngle = trueSolarTime / 4 - 180;
  if (hourAngle < -180) hourAngle += 360;

  const latRad = toRad(lat);
  const declRad = toRad(declination);
  const haRad = toRad(hourAngle);
  const cosZenith = clamp(
    Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad),
    -1,
    1,
  );
  const zenith = toDeg(Math.acos(cosZenith));
  const elevation = 90 - zenith;

  const azDenom = Math.cos(latRad) * Math.sin(toRad(zenith));
  let azimuth: number;
  if (Math.abs(azDenom) < 1e-6) {
    azimuth = lat >= 0 ? 180 : 0;
  } else {
    const azArg = clamp(
      (Math.sin(latRad) * Math.cos(toRad(zenith)) - Math.sin(declRad)) / azDenom,
      -1,
      1,
    );
    azimuth = 180 - toDeg(Math.acos(azArg));
    if (hourAngle > 0) azimuth = -azimuth;
  }
  azimuth = normalizeDegrees(azimuth);

  return {
    elevation,
    apparentElevation: elevation + refractionCorrection(elevation),
    azimuth,
    declination,
    equationOfTimeMin,
    hourAngle,
  };
}

/** Sun is treated as up once the solar disk clears the refracted horizon. */
export const HORIZON_ELEVATION = -0.833;
/** Civil twilight: sun 6° below the geometric horizon. */
export const CIVIL_TWILIGHT_ELEVATION = -6;
const EARTH_RADIUS_M = 6_371_000;

export function isSunUp(elevation: number, horizonElevation = HORIZON_ELEVATION): boolean {
  return elevation >= horizonElevation;
}

/**
 * Geometric horizon dip from observer altitude.
 * Label any journey use as an estimated cruise-altitude effect.
 */
export function horizonDipDegrees(altitudeM: number): number {
  if (!Number.isFinite(altitudeM) || altitudeM <= 0) return 0;
  return toDeg(Math.acos(clamp(EARTH_RADIUS_M / (EARTH_RADIUS_M + altitudeM), -1, 1)));
}

/** Apparent sunrise/sunset elevation after refraction and optional altitude dip. */
export function horizonElevationForAltitude(altitudeM = 0): number {
  return HORIZON_ELEVATION - horizonDipDegrees(altitudeM);
}

export interface SolarDayEvents {
  sunriseUtc: Date | null;
  sunsetUtc: Date | null;
  civilDawnUtc: Date | null;
  civilDuskUtc: Date | null;
  solarNoonUtc: Date;
  polarDay: boolean;
  polarNight: boolean;
}

function solarDeclinationAndEqTime(date: Date): { declination: number; equationOfTimeMin: number } {
  const sun = solarPosition(date, 0, 0);
  return { declination: sun.declination, equationOfTimeMin: sun.equationOfTimeMin };
}

function hourAngleForZenith(lat: number, declination: number, zenithDeg: number): number | null {
  const latRad = toRad(lat);
  const declRad = toRad(declination);
  const arg =
    Math.cos(toRad(zenithDeg)) / (Math.cos(latRad) * Math.cos(declRad)) - Math.tan(latRad) * Math.tan(declRad);
  if (arg > 1 || arg < -1) return null;
  return toDeg(Math.acos(clamp(arg, -1, 1)));
}

function eventUtcMinutes(rise: boolean, jd: number, lat: number, lon: number, zenithDeg: number): number | null {
  const first = rawEventUtcMinutes(rise, jd, lat, lon, zenithDeg);
  if (first == null) return null;
  return rawEventUtcMinutes(rise, jd + first / 1440, lat, lon, zenithDeg);
}

function rawEventUtcMinutes(rise: boolean, jd: number, lat: number, lon: number, zenithDeg: number): number | null {
  const date = new Date((jd - 2440587.5) * 86400000);
  const { declination, equationOfTimeMin } = solarDeclinationAndEqTime(date);
  const hourAngle = hourAngleForZenith(lat, declination, zenithDeg);
  if (hourAngle == null) return null;
  const signed = rise ? hourAngle : -hourAngle;
  return 720 - 4 * (lon + signed) - equationOfTimeMin;
}

function utcFromDayMinutes(year: number, month: number, day: number, minutes: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0) + minutes * 60000);
}

function julianDayUtcMidnight(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day) / 86400000 + 2440587.5;
}

/**
 * NOAA sunrise, sunset, civil twilight, and solar noon for a UTC calendar day.
 * Times can fall on the previous or next UTC date for eastern longitudes.
 */
export function solarDayEvents(
  year: number,
  month: number,
  day: number,
  lat: number,
  lon: number,
  altitudeM = 0,
): SolarDayEvents {
  const jd = julianDayUtcMidnight(year, month, day);
  const noonDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const { equationOfTimeMin } = solarDeclinationAndEqTime(noonDate);
  const solarNoonUtc = utcFromDayMinutes(year, month, day, 720 - 4 * lon - equationOfTimeMin);

  const riseZenith = 90.833 + horizonDipDegrees(altitudeM);
  const sunriseMin = eventUtcMinutes(true, jd, lat, lon, riseZenith);
  const sunsetMin = eventUtcMinutes(false, jd, lat, lon, riseZenith);
  const dawnMin = eventUtcMinutes(true, jd, lat, lon, 96);
  const duskMin = eventUtcMinutes(false, jd, lat, lon, 96);

  const noonSun = solarPosition(solarNoonUtc, lat, lon);
  const polarDay = sunriseMin == null && noonSun.elevation > HORIZON_ELEVATION;
  const polarNight = sunriseMin == null && noonSun.elevation <= HORIZON_ELEVATION;

  return {
    sunriseUtc: sunriseMin == null ? null : utcFromDayMinutes(year, month, day, sunriseMin),
    sunsetUtc: sunsetMin == null ? null : utcFromDayMinutes(year, month, day, sunsetMin),
    civilDawnUtc: dawnMin == null ? null : utcFromDayMinutes(year, month, day, dawnMin),
    civilDuskUtc: duskMin == null ? null : utcFromDayMinutes(year, month, day, duskMin),
    solarNoonUtc,
    polarDay,
    polarNight,
  };
}

export function solarDayEventsForInstant(date: Date, lat: number, lon: number, altitudeM = 0): SolarDayEvents {
  return solarDayEvents(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), lat, lon, altitudeM);
}
