import { NextResponse } from "next/server";
import {
  getBearerToken,
  verifyAccessToken,
  createUserScopedClient,
} from "@/lib/supabase";
import { applyVote, applyCorrection } from "@/lib/feedback";
import type { FeedbackRequestBody, FeedbackResponse } from "@/lib/types";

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

    const body = (await request.json()) as Partial<FeedbackRequestBody>;
    if (!body.questionId || !body.answerId || !body.action) {
      return NextResponse.json({ error: "missing_fields" }, { status: 400 });
    }

    const client = createUserScopedClient(token);

    if (body.action === "upvote" || body.action === "downvote") {
      const result = await applyVote(client, body.action, body.answerId);
      if (!result) {
        return NextResponse.json({ error: "answer_not_found" }, { status: 404 });
      }
      const response: FeedbackResponse = {
        success: true,
        answerId: result.answerId,
        status: result.status,
        upvotes: result.upvotes,
        downvotes: result.downvotes,
      };
      return NextResponse.json(response);
    }

    if (body.action === "correction") {
      const correctionText = body.correctionText?.trim();
      if (!correctionText) {
        return NextResponse.json(
          { error: "missing_correction_text" },
          { status: 400 },
        );
      }

      const result = await applyCorrection(
        client,
        body.questionId,
        body.answerId,
        correctionText,
      );
      if (!result) {
        return NextResponse.json({ error: "answer_not_found" }, { status: 404 });
      }

      const response: FeedbackResponse = {
        success: true,
        answerId: body.answerId,
        status: "superseded",
        newAnswerId: result.newAnswerId,
      };
      return NextResponse.json(response);
    }

    return NextResponse.json({ error: "invalid_action" }, { status: 400 });
  } catch (error) {
    console.error("POST /api/feedback failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
