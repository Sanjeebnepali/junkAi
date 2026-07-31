import { NextResponse } from "next/server";
import {
  getBearerToken,
  verifyAccessToken,
  createUserScopedClient,
} from "@/lib/supabase";
import { moveQuestionToBucket } from "@/lib/bucket-assignment";
import type { BucketRequestBody, BucketResponse } from "@/lib/types";

// Manual bucket override: move a question into a different bucket from the
// same conversation, or unlink it into its own standalone bucket
// (targetBucketId: null). Never touches the question/answer rows
// themselves or confidence scoring - purely a topic-grouping change.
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

    const body = (await request.json()) as Partial<BucketRequestBody>;
    if (!body.questionId) {
      return NextResponse.json({ error: "missing_question_id" }, { status: 400 });
    }

    const client = createUserScopedClient(token);
    const result = await moveQuestionToBucket(
      client,
      body.questionId,
      body.targetBucketId ?? null,
    );

    if (!result) {
      return NextResponse.json({ error: "question_or_bucket_not_found" }, { status: 404 });
    }

    const response: BucketResponse = {
      success: true,
      questionId: body.questionId,
      bucketId: result.bucketId,
      bucketLabel: result.bucketLabel,
    };
    return NextResponse.json(response);
  } catch (error) {
    console.error("POST /api/bucket failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
