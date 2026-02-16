import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  type RaceType,
  RACE_DISTANCES,
  formatTime,
  parseTimeToSeconds,
} from "@/lib/strava";
import {
  predictTime,
  getRequiredTimesForTarget,
} from "@/lib/riegel";

const RACE_LABELS: Record<RaceType, string> = {
  full: "フルマラソン",
  half: "ハーフマラソン",
  "10km": "10km",
};

interface AnalyzeRequest {
  activities: {
    id: number;
    name: string;
    distance: number;
    moving_time: number;
    start_date_local: string;
  }[];
  raceType: RaceType;
  targetTime: string;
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

  const { activities: rawActivities, raceType, targetTime } = body;
  const targetSeconds = parseTimeToSeconds(targetTime);
  if (targetSeconds <= 0) {
    return NextResponse.json(
      { error: "有効な目標タイムを入力してください" },
      { status: 400 }
    );
  }

  const activities = rawActivities || [];

  const targetDistKm = RACE_DISTANCES[raceType];
  const raceLabel = RACE_LABELS[raceType];

  // Riegel式で目標達成に必要な基準距離タイム
  const requiredTimes = getRequiredTimesForTarget(raceType, targetSeconds);

  // 各アクティビティから目標レースの予測タイムと到達度を計算
  const activityAnalyses = activities.map((a: { distance: number; moving_time: number; name: string; start_date_local: string }) => {
    const distKm = a.distance / 1000;
    const predictedSeconds = predictTime(
      distKm,
      a.moving_time,
      targetDistKm
    );
    const achievementPercent =
      (targetSeconds / predictedSeconds) * 100;
    return {
      name: a.name || "名前なし",
      distanceKm: distKm.toFixed(2),
      time: formatTime(a.moving_time),
      date: a.start_date_local,
      predictedRaceTime: formatTime(predictedSeconds),
      achievementPercent: Math.round(achievementPercent * 10) / 10,
    };
  });

  // ベスト（最も到達度が高い）のアクティビティ
  const best = [...activityAnalyses].sort(
    (a, b) => b.achievementPercent - a.achievementPercent
  )[0];

  const ai = new GoogleGenAI({ apiKey });
  const systemPrompt = `あなたはランニングコーチです。ユーザーのStravaのランニングデータとRiegel式による分析結果を元に、目標レースタイムへの到達度とアドバイスを日本語で簡潔に伝えてください。

Riegel式について：距離とタイムの換算に使われる一般的な公式です。10kmのタイムからフルマラソンの予測タイムなどを算出できます。`;

  const userContent = `
【ユーザーの目標】
- レース種目: ${raceLabel}
- 目標タイム: ${targetTime}

【目標達成に必要な基準距離のタイム（Riegel式による逆算）】
${requiredTimes.map((r) => `- ${r.label}: ${formatTime(r.timeSeconds)} 程度`).join("\n")}

【直近のランニングアクティビティと分析結果】
${activityAnalyses.slice(0, 10).map((a) => 
  `- ${a.name}: ${a.distanceKm}km を ${a.time} (${a.date}) → 予測${raceLabel}タイム: ${a.predictedRaceTime}、到達度: ${a.achievementPercent}%`
).join("\n")}

${best ? `【最も成績が良い走り】
${best.name}: ${best.distanceKm}km を ${best.time} → 到達度 ${best.achievementPercent}%` : ""}

${activityAnalyses.length === 0 ? "直近のランニングデータはありません。" : ""}

上記を踏まえ、以下を200〜400字程度で回答してください：
1. 現在の到達度の総括
2. 目標達成のために「〇〇kmを何分で走れるようになると良い」といった具体的な目安
3. 簡単なアドバイス（1〜2文）
`.trim();

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: userContent,
      config: {
        systemInstruction: systemPrompt,
        maxOutputTokens: 800,
      },
    });

    const analysis = response.text ?? "";

    return NextResponse.json({
      analysis,
      requiredTimes: requiredTimes.map((r) => ({
        distance: r.label,
        timeSeconds: r.timeSeconds,
        timeFormatted: formatTime(r.timeSeconds),
      })),
      activityAnalyses,
      best: best || null,
    });
  } catch (err) {
    console.error("Gemini API error:", err);
    return NextResponse.json(
      { error: "AI分析中にエラーが発生しました" },
      { status: 500 }
    );
  }
}
