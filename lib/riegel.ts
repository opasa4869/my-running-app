/**
 * Riegel式によるランニングタイム換算
 * T2 = T1 × (D2/D1)^1.06
 * 一般に使われている指数は1.06（ペースが距離の増加に伴い低下することを反映）
 */

import type { RaceType } from "./strava";
import { RACE_DISTANCES } from "./strava";

const RIEGEL_EXPONENT = 1.06;

/**
 * 既知の距離・タイムから別距離の予測タイムを計算（秒）
 */
export function predictTime(
  knownDistanceKm: number,
  knownTimeSeconds: number,
  targetDistanceKm: number
): number {
  if (knownDistanceKm <= 0 || targetDistanceKm <= 0) return 0;
  const ratio = Math.pow(targetDistanceKm / knownDistanceKm, RIEGEL_EXPONENT);
  return knownTimeSeconds * ratio;
}

/**
 * 目標距離の目標タイムを達成するために、基準距離で必要なタイムを逆算（秒）
 * 例: フルマラソン4時間なら10kmは何分か → T1 = T2 / (D2/D1)^1.06
 */
export function requiredTimeForDistance(
  targetDistanceKm: number,
  targetTimeSeconds: number,
  referenceDistanceKm: number
): number {
  if (targetDistanceKm <= 0 || referenceDistanceKm <= 0) return 0;
  const ratio = Math.pow(targetDistanceKm / referenceDistanceKm, RIEGEL_EXPONENT);
  return targetTimeSeconds / ratio;
}

/**
 * 目標レースに対して、各基準距離で必要なタイムを計算
 */
export function getRequiredTimesForTarget(
  raceType: RaceType,
  targetTimeSeconds: number
): { distance: string; timeSeconds: number; label: string }[] {
  const targetDistKm = RACE_DISTANCES[raceType];
  const references = [
    { km: 5, label: "5km" },
    { km: 10, label: "10km" },
    { km: 21.0975, label: "ハーフマラソン" },
  ].filter((r) => r.km < targetDistKm); // 目標より短い距離のみ

  return references.map(({ km, label }) => ({
    distance: label,
    timeSeconds: requiredTimeForDistance(targetDistKm, targetTimeSeconds, km),
    label,
  }));
}
