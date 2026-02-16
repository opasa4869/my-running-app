"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import {
  type RaceType,
  parseTimeToSeconds,
} from "@/lib/strava";
import { getTargetTimeOptions } from "@/lib/target-time-options";

interface StravaActivity {
  id: number;
  name: string;
  type: string;
  sport_type: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  start_date: string;
  start_date_local: string;
}

interface RequiredTime {
  distance: string;
  timeSeconds: number;
  timeFormatted: string;
}

interface Aggregate {
  avgDistKm: string;
  avgPace: string;
  runsPerWeek: string;
  spanDays: number;
  runCount: number;
  predictedRaceTime: string;
  achievementPercent: number;
}

interface AnalyzeResult {
  analysis: string;
  requiredTimes: RequiredTime[];
  aggregate: Aggregate | null;
}

const RACE_LABELS: Record<RaceType, string> = {
  full: "フルマラソン",
  half: "ハーフマラソン",
  "10km": "10km",
};

const DEFAULT_TARGET_BY_RACE: Record<RaceType, string> = {
  "10km": "50:00",
  half: "2:00:00",
  full: "4:00:00",
};

export default function GoalAchievement() {
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<StravaActivity[]>([]);
  const [raceType, setRaceType] = useState<RaceType>("10km");
  const [targetTime, setTargetTime] = useState("50:00");
  const [weeksUntilRace, setWeeksUntilRace] = useState(12);
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetOptions = getTargetTimeOptions(raceType);
  const currentOptionValid = targetOptions.some((o) => o.value === targetTime);

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/status");
      const data = await res.json();
      setConnected(data.connected);
    } catch {
      setConnected(false);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchActivities = useCallback(async () => {
    const res = await fetch("/api/activities");
    const data = await res.json();

    if (res.status === 401 && data.needsAuth) {
      setConnected(false);
      setActivities([]);
      return;
    }

    if (!res.ok) {
      setError(data.error || "データの取得に失敗しました");
      setActivities([]);
      return;
    }

    setError(null);
    setActivities(data.activities || []);
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (connected) {
      fetchActivities();
    } else {
      setActivities([]);
    }
  }, [connected, fetchActivities]);

  useEffect(() => {
    if (!currentOptionValid && targetOptions.length > 0) {
      setTargetTime(targetOptions[0].value);
    }
  }, [raceType, currentOptionValid, targetOptions]);

  const handleRaceTypeChange = (type: RaceType) => {
    setRaceType(type);
    setTargetTime(DEFAULT_TARGET_BY_RACE[type]);
    setResult(null);
  };

  const handleAnalyze = useCallback(async () => {
    const targetSeconds = parseTimeToSeconds(targetTime);
    if (targetSeconds <= 0) return;

    setAnalyzing(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activities: activities.map((a) => ({
            distance: a.distance,
            moving_time: a.moving_time,
            start_date_local: a.start_date_local,
          })),
          raceType,
          targetTime,
          weeksUntilRace,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "分析に失敗しました");
        return;
      }
      setResult(data);
    } catch {
      setError("分析中にエラーが発生しました");
    } finally {
      setAnalyzing(false);
    }
  }, [activities, raceType, targetTime, weeksUntilRace]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setConnected(false);
    setActivities([]);
    setResult(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-50">
          目標タイム到達度
        </h1>
        <p className="mt-2 text-stone-600 dark:text-stone-400">
          StravaのデータとRiegel式で分析。直近10回の集計から到達見込みと練習プランを提案
        </p>
      </div>

      <div className="rounded-2xl bg-stone-100 p-6 dark:bg-stone-900">
        {!connected ? (
          <div className="space-y-4">
            <p className="text-stone-700 dark:text-stone-300">
              Stravaでログインしてランニングデータを取得します
            </p>
            <a
              href="/api/auth/strava"
              className="inline-flex items-center gap-2 rounded-full bg-[#FC4C02] px-6 py-3 font-semibold text-white transition hover:bg-[#e04300]"
            >
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.599h4.172L10.463 0l-7 13.828h4.169" />
              </svg>
              Stravaでログイン
            </a>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FC4C02] text-white">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.599h4.172L10.463 0l-7 13.828h4.169" />
                </svg>
              </div>
              <span className="font-medium text-stone-800 dark:text-stone-200">
                Stravaに接続済み
              </span>
            </div>
            <button
              onClick={handleLogout}
              className="text-sm text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200"
            >
              接続を解除
            </button>
          </div>
        )}
      </div>

      {connected && (
        <>
          <div className="space-y-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-stone-700 dark:bg-stone-900">
            <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-50">
              目標設定
            </h2>

            <div>
              <label className="mb-2 block text-sm font-medium text-stone-700 dark:text-stone-300">
                レース種目
              </label>
              <div className="flex gap-2">
                {(["10km", "half", "full"] as const).map((type) => (
                  <button
                    key={type}
                    onClick={() => handleRaceTypeChange(type)}
                    className={`flex-1 rounded-xl px-4 py-3 text-sm font-medium transition ${
                      raceType === type
                        ? "bg-orange-500 text-white"
                        : "bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-400 dark:hover:bg-stone-700"
                    }`}
                  >
                    {RACE_LABELS[type]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-stone-700 dark:text-stone-300">
                目標タイム（10分刻み）
              </label>
              <select
                value={targetTime}
                onChange={(e) => setTargetTime(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-stone-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100"
              >
                {targetOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm text-stone-600 dark:text-stone-400">
                レースまで
              </label>
              <select
                value={weeksUntilRace}
                onChange={(e) => setWeeksUntilRace(Number(e.target.value))}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm dark:border-stone-600 dark:bg-stone-800"
              >
                {[4, 6, 8, 10, 12, 16, 20].map((w) => (
                  <option key={w} value={w}>
                    {w}週間
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                {error}
              </div>
            )}

            <button
              onClick={handleAnalyze}
              disabled={analyzing}
              className="w-full rounded-xl bg-orange-500 px-6 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {analyzing ? "分析中…" : "分析・練習プランを生成"}
            </button>
          </div>

          {result && result.requiredTimes.length > 0 && (
            <div className="rounded-2xl border border-stone-200 bg-amber-50/50 p-6 dark:border-stone-700 dark:bg-amber-950/20">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                目標達成の目安（Riegel式）
              </h3>
              <p className="mb-4 text-sm text-stone-600 dark:text-stone-400">
                {RACE_LABELS[raceType]}を{targetTime}で走るには、以下のタイムが目安です。
              </p>
              <ul className="space-y-1">
                {result.requiredTimes.map((r) => (
                  <li key={r.distance} className="flex justify-between text-stone-800 dark:text-stone-200">
                    <span>{r.distance}</span>
                    <span className="font-mono font-medium">{r.timeFormatted}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result?.aggregate && (
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 dark:border-stone-700 dark:bg-stone-900/50">
              <h3 className="mb-3 text-sm font-semibold text-stone-800 dark:text-stone-200">
                直近{result.aggregate.runCount}回の集計
              </h3>
              <ul className="space-y-1 text-sm text-stone-600 dark:text-stone-400">
                <li>平均距離: {result.aggregate.avgDistKm}km</li>
                <li>平均ペース: {result.aggregate.avgPace}/km</li>
                <li>練習頻度: 週{result.aggregate.runsPerWeek}回</li>
                <li>予測{RACE_LABELS[raceType]}タイム: {result.aggregate.predictedRaceTime}（到達度 {result.aggregate.achievementPercent}%）</li>
              </ul>
            </div>
          )}

          {result?.analysis && (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-stone-700 dark:bg-stone-900">
              <h3 className="mb-4 text-lg font-semibold text-stone-900 dark:text-stone-50">
                分析・練習プラン
              </h3>
              <div className="prose prose-stone max-w-none text-sm dark:prose-invert prose-p:leading-relaxed prose-ul:my-2 prose-li:my-0 prose-headings:text-base prose-headings:mt-4 prose-headings:mb-2">
                <ReactMarkdown>{result.analysis}</ReactMarkdown>
              </div>
            </div>
          )}

          {connected && activities.length === 0 && !loading && (
            <p className="text-center text-stone-500">
              直近90日間にランニングアクティビティがありません
            </p>
          )}

          {connected && activities.length > 0 && !result && !analyzing && (
            <p className="text-center text-stone-500">
              目標を設定して「分析・練習プランを生成」をクリックしてください
            </p>
          )}
        </>
      )}

      <UrlErrorHandler />
    </div>
  );
}

function UrlErrorHandler() {
  const searchParams = useSearchParams();
  const err = searchParams.get("error");

  if (!err) return null;

  const messages: Record<string, string> = {
    access_denied: "Stravaの接続がキャンセルされました",
    token_exchange_failed: "認証に失敗しました。再度お試しください",
    no_code: "認証コードが取得できませんでした",
  };
  const message = messages[err] || "エラーが発生しました";

  return (
    <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-200">
      {message}
    </div>
  );
}
