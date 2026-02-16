"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import {
  type RaceType,
  parseTimeToSeconds,
} from "@/lib/strava";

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

interface ActivityAnalysis {
  name: string;
  distanceKm: string;
  time: string;
  date: string;
  predictedRaceTime: string;
  achievementPercent: number;
}

interface RequiredTime {
  distance: string;
  timeSeconds: number;
  timeFormatted: string;
}

interface AnalyzeResult {
  analysis: string;
  requiredTimes: RequiredTime[];
  activityAnalyses: ActivityAnalysis[];
  best: ActivityAnalysis | null;
}

const RACE_LABELS: Record<RaceType, string> = {
  full: "フルマラソン",
  half: "ハーフマラソン",
  "10km": "10km",
};

export default function GoalAchievement() {
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<StravaActivity[]>([]);
  const [raceType, setRaceType] = useState<RaceType>("10km");
  const [targetTime, setTargetTime] = useState("50:00");
  const [analyzeResult, setAnalyzeResult] = useState<AnalyzeResult | null>(null);
  const [analyzeLoading, setAnalyzeLoading] = useState(false);
  const [trainingPlan, setTrainingPlan] = useState<string | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [weeksUntilRace, setWeeksUntilRace] = useState(12);
  const [error, setError] = useState<string | null>(null);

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

  const handleAnalyze = useCallback(async () => {
    const targetSeconds = parseTimeToSeconds(targetTime);
    if (targetSeconds <= 0) {
      setError("有効な目標タイムを入力してください");
      return;
    }

    setAnalyzeLoading(true);
    setError(null);
    setTrainingPlan(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activities: activities.map((a) => ({
            id: a.id,
            name: a.name,
            distance: a.distance,
            moving_time: a.moving_time,
            start_date_local: a.start_date_local,
          })),
          raceType,
          targetTime,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "分析に失敗しました");
        setAnalyzeResult(null);
        return;
      }
      setAnalyzeResult(data);
    } catch {
      setError("分析中にエラーが発生しました");
      setAnalyzeResult(null);
    } finally {
      setAnalyzeLoading(false);
    }
  }, [activities, raceType, targetTime]);

  const handleGeneratePlan = useCallback(async () => {
    const targetSeconds = parseTimeToSeconds(targetTime);
    if (targetSeconds <= 0) {
      setError("有効な目標タイムを入力してください");
      return;
    }

    setPlanLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/training-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activities: activities.map((a) => ({
            id: a.id,
            name: a.name,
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
        setError(data.error || "練習プランの生成に失敗しました");
        setTrainingPlan(null);
        return;
      }
      setTrainingPlan(data.plan);
    } catch {
      setError("練習プランの生成中にエラーが発生しました");
      setTrainingPlan(null);
    } finally {
      setPlanLoading(false);
    }
  }, [activities, raceType, targetTime, weeksUntilRace]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setConnected(false);
    setActivities([]);
    setAnalyzeResult(null);
    setTrainingPlan(null);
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
      {/* ヘッダー */}
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-50">
          目標タイム到達度
        </h1>
        <p className="mt-2 text-stone-600 dark:text-stone-400">
          StravaのデータとRiegel式で分析。10kmなど短い距離から目標レースの到達度を算出
        </p>
      </div>

      {/* Stravaログイン */}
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
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden
              >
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
          {/* 目標設定 */}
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
                    onClick={() => setRaceType(type)}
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
                目標タイム
              </label>
              <input
                type="text"
                value={targetTime}
                onChange={(e) => setTargetTime(e.target.value)}
                placeholder="例: 50:00 または 3:30:00"
                className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-stone-900 placeholder-stone-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100"
              />
              <p className="mt-1 text-xs text-stone-500">
                MM:SS または HH:MM:SS 形式
              </p>
            </div>

            {error && (
              <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                {error}
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={handleAnalyze}
                disabled={activities.length === 0 || analyzeLoading}
                className="flex-1 rounded-xl bg-orange-500 px-6 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {analyzeLoading ? "分析中…" : "到達度を分析"}
              </button>
              <button
                onClick={handleGeneratePlan}
                disabled={planLoading}
                className="flex-1 rounded-xl border border-orange-500 bg-white px-6 py-3 font-semibold text-orange-500 transition hover:bg-orange-50 dark:border-orange-500 dark:bg-transparent dark:hover:bg-orange-950/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {planLoading ? "生成中…" : "練習プランを作成"}
              </button>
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
          </div>

          {/* 目標達成に必要な基準タイム（Riegel式） */}
          {analyzeResult && analyzeResult.requiredTimes.length > 0 && (
            <div className="rounded-2xl border border-stone-200 bg-amber-50/50 p-6 dark:border-stone-700 dark:bg-amber-950/20">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                目標達成の目安（Riegel式）
              </h3>
              <p className="mb-4 text-sm text-stone-600 dark:text-stone-400">
                {RACE_LABELS[raceType]}を{targetTime}で走るには、以下のタイムで走れると良い目安です。
              </p>
              <ul className="space-y-1">
                {analyzeResult.requiredTimes.map((r) => (
                  <li
                    key={r.distance}
                    className="flex justify-between text-stone-800 dark:text-stone-200"
                  >
                    <span>{r.distance}</span>
                    <span className="font-mono font-medium">{r.timeFormatted}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* AI分析結果 */}
          {analyzeResult?.analysis && (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-stone-700 dark:bg-stone-900">
              <h3 className="mb-3 text-lg font-semibold text-stone-900 dark:text-stone-50">
                AI分析
              </h3>
              <div className="prose prose-stone max-w-none text-sm dark:prose-invert prose-p:leading-relaxed prose-ul:my-2 prose-li:my-0">
                <ReactMarkdown>{analyzeResult.analysis}</ReactMarkdown>
              </div>
            </div>
          )}

          {/* アクティビティ分析（Riegel式による到達度） */}
          {analyzeResult && analyzeResult.activityAnalyses.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-50">
                直近のランニング（Riegel式で予測）
              </h2>
              <p className="text-sm text-stone-500">
                短い距離の走りから{RACE_LABELS[raceType]}の予測タイムと到達度を算出しています
              </p>
              <div className="space-y-3">
                {analyzeResult.activityAnalyses
                  .sort((a, b) => b.achievementPercent - a.achievementPercent)
                  .map((a, i) => (
                    <div
                      key={`${a.name}-${a.date}-${i}`}
                      className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm dark:border-stone-700 dark:bg-stone-900"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                            {a.name}
                          </p>
                          <p className="mt-1 text-sm text-stone-500">
                            {a.distanceKm} km · {a.time} ·{" "}
                            {new Date(a.date).toLocaleDateString("ja-JP")}
                          </p>
                          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                            予測{RACE_LABELS[raceType]}タイム: {a.predictedRaceTime}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-lg font-bold ${
                              a.achievementPercent >= 100
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                            }`}
                          >
                            {a.achievementPercent.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* 練習プラン */}
          {trainingPlan && (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-stone-700 dark:bg-stone-900">
              <h3 className="mb-4 text-lg font-semibold text-stone-900 dark:text-stone-50">
                練習プラン
              </h3>
              <div className="prose prose-stone max-w-none text-sm dark:prose-invert prose-headings:text-base prose-ul:my-2 prose-li:my-0.5">
                <ReactMarkdown>{trainingPlan}</ReactMarkdown>
              </div>
            </div>
          )}

          {connected && activities.length === 0 && !loading && (
            <p className="text-center text-stone-500">
              直近90日間にランニングアクティビティがありません
            </p>
          )}

          {connected &&
            activities.length > 0 &&
            !analyzeResult &&
            !analyzeLoading && (
              <p className="text-center text-stone-500">
                目標を設定して「到達度を分析」または「練習プランを作成」をクリックしてください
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
