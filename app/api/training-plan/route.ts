import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  type RaceType,
  RACE_DISTANCES,
  formatTime,
  parseTimeToSeconds,
} from "@/lib/strava";
import { predictTime } from "@/lib/riegel";

const RACE_LABELS: Record<RaceType, string> = {
  full: "フルマラソン",
  half: "ハーフマラソン",
  "10km": "10km",
};

interface TrainingPlanRequest {
  activities: {
    id: number;
    name: string;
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

  let body: TrainingPlanRequest;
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

  const activities = rawActivities || [];

  const targetDistKm = RACE_DISTANCES[raceType];
  const raceLabel = RACE_LABELS[raceType];

  // 最近の走りから目標レースの予測タイムと到達度を算出
  const analyses = activities.map((a: { distance: number; moving_time: number; name: string; start_date_local: string }) => {
    const distKm = a.distance / 1000;
    const predicted = predictTime(distKm, a.moving_time, targetDistKm);
    const achievement = (targetSeconds / predicted) * 100;
    return {
      name: a.name,
      distKm,
      time: formatTime(a.moving_time),
      date: a.start_date_local,
      predicted: formatTime(predicted),
      achievement,
    };
  });

  const best = analyses.length > 0
    ? analyses.reduce((a, b) => (a.achievement > b.achievement ? a : b))
    : null;

  const ai = new GoogleGenAI({ apiKey });
  const systemPrompt = `あなたは経験豊富なランニングコーチです。ユーザーの現状と目標に基づき、週単位の練習プランを日本語で作成してください。
プランは具体的で実行可能にし、週のランニング量（km）、キー workout（例：インターバル、テンポ走、LSD）、休息日の目安を含めてください。
マークダウン形式で、見出しと箇条書きを使って整理してください。`;

  const userContent = `
【ユーザーの目標】
- レース種目: ${raceLabel}
- 目標タイム: ${targetTime}
- レースまで: 約${weeksUntilRace}週間

【直近のランニング状況】
${analyses.length > 0 
  ? analyses.slice(0, 8).map((a) => 
      `- ${a.name}: ${a.distKm.toFixed(1)}km を ${a.time} (到達度: ${a.achievement.toFixed(1)}%)`
    ).join("\n")
  : "直近のランニングデータはありません。初心者としてのプランを作成してください。"}

${best ? `【ベストの走り】${best.distKm.toFixed(1)}km を ${best.time} → 目標への到達度 ${best.achievement.toFixed(1)}%` : ""}

上記を踏まえ、${weeksUntilRace}週間分の週別練習プランをMarkdown形式で作成してください。各週に以下を含めてください：
- その週の目標（総走行距離の目安など）
- 具体的な練習内容（日別または種目別）
- ポイント・注意事項

400〜800字程度で、実践的で無理のないプランにしてください。
`.trim();

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: userContent,
      config: {
        systemInstruction: systemPrompt,
        maxOutputTokens: 1500,
      },
    });

    const plan = response.text ?? "";

    return NextResponse.json({ plan });
  } catch (err) {
    console.error("Gemini API error:", err);
    return NextResponse.json(
      { error: "練習プランの生成中にエラーが発生しました" },
      { status: 500 }
    );
  }
}
