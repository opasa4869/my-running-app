/**
 * Strava API ユーティリティ
 */

export const STRAVA_API_BASE = "https://www.strava.com/api/v3";
export const STRAVA_OAUTH_URL = "https://www.strava.com/oauth";

export type RaceType = "full" | "half" | "10km";

export const RACE_DISTANCES: Record<RaceType, number> = {
  full: 42.195,   // フルマラソン (km)
  half: 21.0975,  // ハーフマラソン (km)
  "10km": 10,
};

// 各レース距離で有効とみなす距離範囲 (km)
export const RACE_DISTANCE_RANGES: Record<RaceType, { min: number; max: number }> = {
  full: { min: 38, max: 45 },
  half: { min: 18, max: 24 },
  "10km": { min: 8, max: 12 },
};

export interface StravaActivity {
  id: number;
  name: string;
  type: string;
  sport_type: string;
  distance: number;      // meters
  moving_time: number;   // seconds
  elapsed_time: number;  // seconds
  start_date: string;
  start_date_local: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  expires_in: number;
}

/**
 * 秒を HH:MM:SS 形式に変換
 */
export function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const parts = [h, m, s].map((n) => n.toString().padStart(2, "0"));
  return h > 0 ? parts.join(":") : `${parts[1]}:${parts[2]}`;
}

/**
 * HH:MM:SS または MM:SS を秒に変換
 */
export function parseTimeToSeconds(timeStr: string): number {
  const parts = timeStr.trim().split(":").map(Number);
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}

/**
 * ランニングのみにフィルタ
 */
export function isRunningActivity(activity: StravaActivity): boolean {
  return activity.type === "Run" || activity.sport_type === "Run";
}

/**
 * レースタイプに合致する距離かチェック
 */
export function isWithinRaceDistance(
  distanceMeters: number,
  raceType: RaceType
): boolean {
  const distKm = distanceMeters / 1000;
  const range = RACE_DISTANCE_RANGES[raceType];
  return distKm >= range.min && distKm <= range.max;
}
