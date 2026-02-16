import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/app-url";

const STRAVA_OAUTH_URL = "https://www.strava.com/oauth/authorize";

export async function GET() {
  const clientId = process.env.STRAVA_CLIENT_ID;
  const appUrl = getAppUrl();

  if (!clientId) {
    return NextResponse.json(
      { error: "STRAVA_CLIENT_ID が設定されていません" },
      { status: 500 }
    );
  }

  const redirectUri = `${appUrl}/api/auth/callback`;
  const scope = "activity:read_all,read";

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    approval_prompt: "force",
    scope,
  });

  const authUrl = `${STRAVA_OAUTH_URL}?${params.toString()}`;
  return NextResponse.redirect(authUrl);
}
