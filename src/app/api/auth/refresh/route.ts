import { NextResponse } from "next/server";
import { refreshAccessToken } from "@/lib/supabase";
import type { RefreshTokenRequestBody, RefreshTokenResponse } from "@/lib/types";

// Lets the browser extension silently refresh its stored session instead of
// asking the student to reconnect every ~hour (an access token's lifetime) -
// see extension/background.js's callAsk(), which calls this on a 401 before
// giving up. Knowledge of a valid refresh token is itself the credential
// here (same as calling Supabase's own refresh grant directly would be) -
// this route doesn't add any authorization beyond what already exists.
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<RefreshTokenRequestBody>;
    if (!body.refreshToken) {
      return NextResponse.json({ error: "missing_refresh_token" }, { status: 400 });
    }

    const result = await refreshAccessToken(body.refreshToken);
    if (!result) {
      return NextResponse.json({ error: "refresh_failed" }, { status: 401 });
    }

    const response: RefreshTokenResponse = result;
    return NextResponse.json(response);
  } catch (error) {
    console.error("POST /api/auth/refresh failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
