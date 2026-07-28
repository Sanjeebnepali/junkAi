import { NextResponse } from "next/server";
import {
  getBearerToken,
  verifyAccessToken,
  createUserScopedClient,
} from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { generateEmbedding, toPgVector } from "@/lib/embeddings";
import {
  generateFreshAnswer,
  synthesizeAnswer,
  type PastMatch,
} from "@/lib/answer-generation";
import type { AskRequestBody, AskResponse } from "@/lib/types";

// Below this cosine similarity, a past question isn't considered close
// enough to draw on - fresh generation is more honest than forcing a
// synthesis out of loosely related material. Starting point; tune once
// there's real usage data on what "relevant" looks like in practice.
const SIMILARITY_THRESHOLD = 0.75;
const MAX_MATCHES = 5;

interface RawMatch {
  id: string;
  text: string;
  similarity: number;
}

async function buildPastMatches(matches: RawMatch[]): Promise<PastMatch[]> {
  const matchedIds = matches.map((match) => match.id);

  const { data: pastAnswers, error } = await supabaseAdmin
    .from("answers")
    .select("question_id, text, status")
    .in("question_id", matchedIds);

  if (error) {
    console.error("fetching answers for matched questions failed", error);
    return [];
  }

  return matches
    .map((match) => ({
      questionText: match.text,
      answers: (pastAnswers ?? [])
        .filter((answer) => answer.question_id === match.id)
        .map((answer) => ({ text: answer.text, status: answer.status })),
    }))
    .filter((match) => match.answers.length > 0);
}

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
    const question = body.question.trim();

    // Step 1 - Embed
    let embedding: number[];
    try {
      embedding = await generateEmbedding(question);
    } catch (error) {
      console.error("embedding generation failed", error);
      return NextResponse.json({ error: "embedding_failed" }, { status: 502 });
    }
    const vector = toPgVector(embedding);

    // Step 2 - Match. Runs via the service-role client: RLS restricts the
    // user-scoped client to that user's own rows, so cross-user matching
    // against other users' shareable questions has to happen admin-side.
    // match_questions() itself already filters is_shareable/deleted_at.
    const { data: rawMatches, error: matchError } = await supabaseAdmin.rpc(
      "match_questions",
      { query_embedding: vector, match_count: MAX_MATCHES },
    );

    if (matchError) {
      console.error("match_questions failed", matchError);
      return NextResponse.json({ error: "match_failed" }, { status: 500 });
    }

    const relevantMatches = (rawMatches ?? []).filter(
      (match) => match.similarity >= SIMILARITY_THRESHOLD,
    );

    // Pull every linked answer regardless of status - a "rejected" answer
    // may still hold the missing piece for this new question. Matches with
    // no answers at all contribute nothing, so they're dropped here too.
    const pastMatches =
      relevantMatches.length > 0 ? await buildPastMatches(relevantMatches) : [];

    // Step 3 - Decide
    const isSynthesized = pastMatches.length > 0;
    let answer: string;
    try {
      answer = isSynthesized
        ? await synthesizeAnswer(question, pastMatches)
        : await generateFreshAnswer(question);
    } catch (error) {
      console.error("answer generation failed", error);
      return NextResponse.json({ error: "generation_failed" }, { status: 502 });
    }

    // Step 4 - Save & respond. User-scoped client for both writes, so RLS
    // keeps enforcing that this question/answer really belongs to this user.
    const client = createUserScopedClient(token);

    const { data: savedQuestion, error: questionInsertError } = await client
      .from("questions")
      .insert({
        user_id: user.id,
        text: question,
        embedding: vector,
        category: body.category ?? null,
      })
      .select("id")
      .single();

    if (questionInsertError || !savedQuestion) {
      console.error("question insert failed", questionInsertError);
      return NextResponse.json({ error: "save_failed" }, { status: 500 });
    }

    const { error: answerInsertError } = await client.from("answers").insert({
      question_id: savedQuestion.id,
      text: answer,
      is_synthesized: isSynthesized,
      status: "accepted",
    });

    if (answerInsertError) {
      console.error("answer insert failed", answerInsertError);
      return NextResponse.json({ error: "save_failed" }, { status: 500 });
    }

    // Never echo back matched questions/answers or any identifying data -
    // only the final synthesized/generated text goes to the client.
    const response: AskResponse = {
      answer,
      isSynthesized,
      matchCount: pastMatches.length,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("POST /api/ask failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
