import type { JourneyResult } from "./journey";
import type { WindowSide } from "./types";

export interface ComfortBreakdown {
  side: WindowSide;
  score: number;
  directSunMin: number;
  harshMin: number;
  meanSunElevation: number;
  cloudRelief: number;
  sunPenalty: number;
  harshPenalty: number;
  elevationPenalty: number;
}

export interface ComfortComparison {
  left: ComfortBreakdown;
  right: ComfortBreakdown;
  better: WindowSide | "either";
  formula: string;
  weatherUsed: boolean;
  meanCloudCoverPct: number | null;
}

export const COMFORT_FORMULA =
  "Score starts at 100. Subtract (direct-sun minutes ÷ daylight minutes) × 45, (harsh-sun minutes ÷ trip minutes) × 25, and (mean solar elevation while that window is in sun ÷ 90) × 15. If cloud cover is available, add back up to 70% of the direct-sun penalty in proportion to mean cloud cover. The result is clamped to 0–100. This is a comparison aid, not a medical heat or UV index.";

function meanElevationInSun(result: JourneyResult, side: WindowSide): number {
  const hits = result.samples.filter((sample) => (side === "left" ? sample.klass === "left-sun" : sample.klass === "right-sun"));
  if (hits.length === 0) return 0;
  return hits.reduce((sum, sample) => sum + Math.max(0, sample.elevation), 0) / hits.length;
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function scoreSide(
  result: JourneyResult,
  side: WindowSide,
  meanCloudCoverPct: number | null,
): ComfortBreakdown {
  const daylight = Math.max(result.daylightMin, 1);
  const duration = Math.max(result.durationMin, 1);
  const directSunMin = side === "left" ? result.leftDirectSunMin : result.rightDirectSunMin;
  const harshMin = side === "left" ? result.leftHarshMin : result.rightHarshMin;
  const meanSunElevation = meanElevationInSun(result, side);
  const sunPenalty = (directSunMin / daylight) * 45;
  const harshPenalty = (harshMin / duration) * 25;
  const elevationPenalty = (meanSunElevation / 90) * 15;
  const cloud = meanCloudCoverPct == null ? 0 : Math.max(0, Math.min(100, meanCloudCoverPct)) / 100;
  const cloudRelief = meanCloudCoverPct == null ? 0 : sunPenalty * 0.7 * cloud;
  const score = clampScore(100 - sunPenalty - harshPenalty - elevationPenalty + cloudRelief);
  return {
    side,
    score,
    directSunMin,
    harshMin,
    meanSunElevation,
    cloudRelief,
    sunPenalty,
    harshPenalty,
    elevationPenalty,
  };
}

export function compareComfort(result: JourneyResult, meanCloudCoverPct: number | null = null): ComfortComparison {
  const left = scoreSide(result, "left", meanCloudCoverPct);
  const right = scoreSide(result, "right", meanCloudCoverPct);
  const gap = Math.abs(left.score - right.score);
  const better: WindowSide | "either" = gap < 3 ? "either" : left.score > right.score ? "left" : "right";
  return {
    left,
    right,
    better,
    formula: COMFORT_FORMULA,
    weatherUsed: meanCloudCoverPct != null,
    meanCloudCoverPct,
  };
}
