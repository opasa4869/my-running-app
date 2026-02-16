import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import type { StravaActivity } from "@/lib/strava";

const STRAVA_API = "https://www.strava.com/api/v3";
const TOKEN_URL = "https://www.strava.com/oauth/token";

async function getValidAccessToken(): Promise<string | null> {
  const cookieStore = await cookies();
  let accessToken = cookieStore.get("strava_access_token")?.value;
  const refreshToken = cookieStore.get("strava_refresh_token")?.value;
  const expiresAt = Number(cookieStore.get("strava_expires_at")?.value || 0);

  // 1時間以内に期限切れの場合はリフレッシュ
  const needsRefresh = Date.now() / 1000 > expiresAt - 3600;

  if (needsRefresh && refreshToken) {
    const clientId = process.env.STRAVA_CLIENT_ID;
    const clientSecret = process.env.STRAVA_CLIENT_SECRET;

    if (!clientId || !clientSecret) return null;

    const params = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    });

    const res = await fetch(`${TOKEN_URL}?${params.toString()}`, {
      method: "POST",
    });

    if (res.ok) {
      const data = await res.json();
      accessToken = data.access_token;

      cookieStore.set("strava_access_token", data.access_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 6,
        path: "/",
      });
      cookieStore.set("strava_expires_at", String(data.expires_at), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
        path: "/",
      });
      if (data.refresh_token) {
        cookieStore.set("strava_refresh_token", data.refresh_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 60 * 60 * 24 * 30,
          path: "/",
        });
      }
    }
  }

  return accessToken || null;
}

export async function GET() {
  const accessToken = await getValidAccessToken();

  if (!accessToken) {
    return NextResponse.json(
      { error: "認証が必要です", needsAuth: true },
      { status: 401 }
    );
  }

  const perPage = 30;
  const before = Math.floor(Date.now() / 1000);
  const after = Math.floor(Date.now() / 1000) - 90 * 24 * 60 * 60; // 90日前

  const res = await fetch(
    `${STRAVA_API}/athlete/activities?before=${before}&after=${after}&per_page=${perPage}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    if (res.status === 401) {
      return NextResponse.json(
        { error: "認証の有効期限が切れています", needsAuth: true },
        { status: 401 }
      );
    }
    const err = await res.text();
    console.error("Strava API error:", err);
    return NextResponse.json(
      { error: "Stravaからデータを取得できませんでした" },
      { status: res.status }
    );
  }

  const activities: StravaActivity[] = await res.json();
  const runs = activities.filter(
    (a) => a.type === "Run" || a.sport_type === "Run"
  );

  return NextResponse.json({ activities: runs });
}
