import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  type RaceType,
  RACE_DISTANCES,
  formatTime,
  parseTimeToSeconds,
} from "@/lib/strava";
import { predictTime, getRequiredTimesForTarget } from "@/lib/riegel";

const RACE_LABELS: Record<RaceType, string> = {
  full: "フルマラソン",
  half: "ハーフマラソン",
  "10km": "10km",
};

interface AnalyzeRequest {
  activities: {
    distance: number;
    moving_time: number;
    start_date_local: string;
  }[];
  raceType: RaceType;
  targetTime: string;
  weeksUntilRace?: number;
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY が設定されていません" },
      { status: 500 }
    );
  }

  let body: AnalyzeRequest;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "リクエストが不正です" },
      { status: 400 }
    );
  }

  const { activities: rawActivities, raceType, targetTime, weeksUntilRace = 12 } = body;
  const targetSeconds = parseTimeToSeconds(targetTime);
  if (targetSeconds <= 0) {
    return NextResponse.json(
      { error: "有効な目標タイムを入力してください" },
      { status: 400 }
    );
  }

  const activities = (rawActivities || []).slice(0, 10);
  const targetDistKm = RACE_DISTANCES[raceType];
  const raceLabel = RACE_LABELS[raceType];

  const requiredTimes = getRequiredTimesForTarget(raceType, targetSeconds);

  // 直近10回分の集計
  let aggregate = null;
  if (activities.length > 0) {
    const totalDist = activities.reduce((s, a) => s + a.distance / 1000, 0);
    const totalTime = activities.reduce((s, a) => s + a.moving_time, 0);
    const avgDistKm = totalDist / activities.length;
    const avgPaceSecPerKm = totalTime / totalDist;
    const dates = activities.map((a) => new Date(a.start_date_local).getTime());
    const spanDays = (Math.max(...dates) - Math.min(...dates)) / (1000 * 60 * 60 * 24) || 1;
    const runsPerWeek = (activities.length / spanDays) * 7;

    const predictedFromAvg = predictTime(avgDistKm, totalTime / activities.length, targetDistKm);
    const achievementPercent = (targetSeconds / predictedFromAvg) * 100;

    aggregate = {
      avgDistKm: avgDistKm.toFixed(1),
      avgPace: formatTime(avgPaceSecPerKm),
      runsPerWeek: runsPerWeek.toFixed(1),
      spanDays: Math.round(spanDays),
      runCount: activities.length,
      predictedRaceTime: formatTime(predictedFromAvg),
      achievementPercent: Math.round(achievementPercent * 10) / 10,
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const systemPrompt = `あなたはランニングコーチです。直近のランニング集計データと目標から、到達見込みと練習プランを日本語で端的に伝えてください。
必ず内容を完結させ、途中で切れないように最後まで出力してください。箇条書きを多用し簡潔に。`;

  const userContent = `
【目標】
- レース: ${raceLabel} ${targetTime}
- レースまで: ${weeksUntilRace}週間

【目標達成の目安（Riegel式）】
${requiredTimes.map((r) => `- ${r.label}: ${formatTime(r.timeSeconds)}`).join("\n")}

【直近${activities.length}回のランニング集計】
${aggregate
  ? `- 平均距離: ${aggregate.avgDistKm}km
- 平均ペース: ${aggregate.avgPace}/km
- 練習頻度: 週${aggregate.runsPerWeek}回
- 予測${raceLabel}タイム: ${aggregate.predictedRaceTime}（到達度${aggregate.achievementPercent}%）`
  : "ランニングデータなし（初心者として想定）"}

以下の2点を、それぞれ150〜250字程度で、簡潔に回答してください。必ず最後まで完結させてください。

## 1. 到達見込み
直近の平均距離・ペース・練習頻度から、あとどのくらいの期間でどのような練習をすれば目標達成できそうか。

## 2. 練習プラン
${weeksUntilRace}週間の週別プラン（週の目標km、キー練習、ポイント）を箇条書きで。
`.trim();

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: userContent,
      config: {
        systemInstruction: systemPrompt,
        maxOutputTokens: 2048,
      },
    });

    const text = response.text ?? "";

    return NextResponse.json({
      analysis: text,
      requiredTimes: requiredTimes.map((r) => ({
        distance: r.label,
        timeSeconds: r.timeSeconds,
        timeFormatted: formatTime(r.timeSeconds),
      })),
      aggregate,
    });
  } catch (err) {
    console.error("Gemini API error:", err);
    return NextResponse.json(
      { error: "分析中にエラーが発生しました" },
      { status: 500 }
    );
  }
}
