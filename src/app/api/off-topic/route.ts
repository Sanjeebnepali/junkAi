import { NextResponse } from "next/server";
import {
  getBearerToken,
  verifyAccessToken,
  createUserScopedClient,
} from "@/lib/supabase";
import type { LogOffTopicRequestBody, LogOffTopicResponse } from "@/lib/types";

// Passive demand-tracking for questions the extension's category classifier
// didn't recognize as one of Kwellix's coding categories (see
// extension/category-classifier.js and content-script.js's passthrough
// branch). Never matched, synthesized, or read back through the app - purely
// a log of what students are asking outside the current scope, so what to
// build next is driven by real usage data instead of guessing.
export async function POST(request: Request) {
  try {
    const token = getBearerToken(request);
    if (!token) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const user = await verifyAccessToken(token);
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as Partial<LogOffTopicRequestBody>;
    const questionText = body.question?.trim();
    if (!questionText) {
      return NextResponse.json({ error: "missing_question" }, { status: 400 });
    }

    const client = createUserScopedClient(token);
    const { error } = await client
      .from("off_topic_questions")
      .insert({ question_text: questionText, user_id: user.id });

    if (error) {
      console.error("logging off-topic question failed", error);
      return NextResponse.json({ error: "log_failed" }, { status: 500 });
    }

    const response: LogOffTopicResponse = { success: true };
    return NextResponse.json(response);
  } catch (error) {
    console.error("POST /api/off-topic failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
