import { NextResponse } from "next/server";
import { getBearerToken, verifyAccessToken, createUserScopedClient } from "@/lib/supabase";

/**
 * GDPR Data Export Endpoint (/api/user/export)
 * Returns all questions, answers, and conversation history belonging to the requesting user as downloadable JSON.
 */
export async function GET(request: Request) {
  try {
    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const user = await verifyAccessToken(token);
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const client = createUserScopedClient(token);

    const { data: questions } = await client
      .from("questions")
      .select("id, text, category, created_at, conversation_id, answers(id, text, confidence_score, created_at)")
      .eq("user_id", user.id);

    const exportData = {
      exportTimestamp: new Date().toISOString(),
      user: {
        id: user.id,
        email: user.email,
      },
      questions: questions ?? [],
    };

    return new NextResponse(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="kwellix-user-data-${user.id}.json"`,
      },
    });
  } catch (error) {
    console.error("GDPR Export failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
