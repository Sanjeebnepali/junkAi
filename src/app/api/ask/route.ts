import { NextResponse } from "next/server";
import {
  getBearerToken,
  verifyAccessToken,
  createUserScopedClient,
} from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { generateEmbedding, toPgVector } from "@/lib/embeddings";
import type { AskRequestBody, AskResponse } from "@/lib/types";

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

    const body = (await request.json()) as Partial<AskRequestBody>;
    if (!body.question || body.question.trim().length === 0) {
      return NextResponse.json(
        { error: "missing_question" },
        { status: 400 },
      );
    }

    const client = createUserScopedClient(token);
    const embedding = await generateEmbedding(body.question);
    const vector = toPgVector(embedding);

    // Cross-user matching requires the service-role key: RLS restricts the
    // user-scoped client to that user's own rows, by design (see the
    // privacy-model migration). Only the match itself runs admin-side -
    // saving the new question below still goes through the user-scoped
    // client so RLS keeps enforcing ownership on the write.
    // No similarity threshold yet - every prior question is a candidate match.
    const { data: matches, error: matchError } = await supabaseAdmin.rpc(
      "match_questions",
      { query_embedding: vector, match_count: 5 },
    );

    if (matchError) {
      console.error("match_questions failed", matchError);
      return NextResponse.json({ error: "match_failed" }, { status: 500 });
    }

    const { data: savedQuestion, error: insertError } = await client
      .from("questions")
      .insert({
        user_id: user.id,
        text: body.question,
        embedding: vector,
        category: body.category ?? null,
      })
      .select("id, user_id, text, category, created_at")
      .single();

    if (insertError || !savedQuestion) {
      console.error("question insert failed", insertError);
      return NextResponse.json({ error: "save_failed" }, { status: 500 });
    }

    const response: AskResponse = {
      matched: (matches?.length ?? 0) > 0,
      question: savedQuestion,
      matches: matches ?? [],
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("POST /api/ask failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
