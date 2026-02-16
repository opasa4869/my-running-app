import type { RaceType } from "./strava";

export interface TargetTimeOption {
  value: string; // "50:00" or "3:30:00"
  label: string; // "50分" or "3時間30分"
}

function toLabel(value: string): string {
  const parts = value.split(":").map(Number);
  if (parts.length === 2) {
    return `${parts[0]}分`;
  }
  if (parts.length === 3) {
    return parts[0] > 0
      ? `${parts[0]}時間${parts[1]}分`
      : `${parts[1]}分`;
  }
  return value;
}

/**
 * 10分刻みの目標タイムオプション
 */
export function getTargetTimeOptions(raceType: RaceType): TargetTimeOption[] {
  const options: TargetTimeOption[] = [];

  switch (raceType) {
    case "10km":
      for (let m = 30; m <= 90; m += 10) {
        const value = `${m}:00`;
        options.push({ value, label: toLabel(value) });
      }
      break;
    case "half":
      for (let h = 1; h <= 2; h++) {
        for (let m = 0; m < 60; m += 10) {
          if (h === 1 && m < 20) continue; // 1:20 から
          if (h === 2 && m > 30) continue; // 2:30 まで
          const value = `${h}:${m.toString().padStart(2, "0")}:00`;
          options.push({ value, label: toLabel(value) });
        }
      }
      break;
    case "full":
      for (let h = 2; h <= 5; h++) {
        for (let m = 0; m < 60; m += 10) {
          if (h === 2 && m < 30) continue; // 2:30 から
          if (h === 5 && m > 30) continue; // 5:30 まで
          const value = `${h}:${m.toString().padStart(2, "0")}:00`;
          options.push({ value, label: toLabel(value) });
        }
      }
      break;
  }

  return options;
}
