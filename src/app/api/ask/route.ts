import { NextResponse, after } from "next/server";
import {
  getBearerToken,
  verifyAccessToken,
  createUserScopedClient,
} from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { generateEmbedding, toPgVector } from "@/lib/embeddings";
import {
  generateFreshAnswerWithFallback,
  summarizeBankEvidence,
  synthesizeAnswer,
  type PastMatch,
} from "@/lib/answer-generation";
import { detectAndLinkRepeatQuestion } from "@/lib/repeat-detection";
import { assignQuestionToBucket } from "@/lib/bucket-assignment";
import { checkRateLimit } from "@/lib/rate-limit";
import type {
  AnswerSourceProvider,
  AskCheckResponse,
  AskRequestBody,
  AskResponse,
  BankEvidence,
} from "@/lib/types";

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
    .select("id, question_id, text, status, confidence_score")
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
        .map((answer) => ({
          id: answer.id,
          text: answer.text,
          status: answer.status,
          confidenceScore: answer.confidence_score,
        })),
    }))
    .filter((match) => match.answers.length > 0);
}

/** Every past-answer id actually fed into a synthesis, across all matched questions - the provenance record's source rows. */
function collectSourceAnswerIds(matches: PastMatch[]): string[] {
  return matches.flatMap((match) => match.answers.map((answer) => answer.id));
}

// Runs via the service-role client: RLS restricts the user-scoped client
// to that user's own rows, so cross-user matching against other users'
// shareable questions has to happen admin-side. match_questions() itself
// already filters is_shareable = true and deleted_at is null, and scopes
// to filter_category when given (falling back to searching every category
// itself if that category is too sparse).
async function findPastMatches(
  question: string,
  vector: string,
  category: string | null,
): Promise<PastMatch[]> {
  // Try hybrid BM25 + Vector search first (RRF score)
  let rawMatches: RawMatch[] | null = null;

  const { data: hybridMatches, error: hybridError } = await supabaseAdmin.rpc(
    "match_questions_hybrid",
    {
      query_text: question,
      query_embedding: vector,
      match_count: MAX_MATCHES,
      filter_category: category ?? undefined,
    },
  );

  if (!hybridError && hybridMatches && hybridMatches.length > 0) {
    rawMatches = hybridMatches as RawMatch[];
  } else {
    // Fall back to dense vector similarity if hybrid RPC is pending deployment or empty
    const { data: vectorMatches, error: matchError } = await supabaseAdmin.rpc(
      "match_questions",
      { query_embedding: vector, match_count: MAX_MATCHES, filter_category: category ?? undefined },
    );

    if (matchError) {
      console.error("match_questions failed", matchError);
      throw new Error("match_failed");
    }
    rawMatches = (vectorMatches ?? []) as RawMatch[];
  }

  const relevantMatches = rawMatches.filter(
    (match) => match.similarity >= 0.01 && match.similarity >= SIMILARITY_THRESHOLD,
  );

  return relevantMatches.length > 0 ? await buildPastMatches(relevantMatches) : [];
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

    // Rate limiting: max 10 requests / minute per user ID
    const rateLimit = checkRateLimit(user.id);
    if (!rateLimit.success) {
      return NextResponse.json(
        {
          error: "too_many_requests",
          message: "Rate limit exceeded. Maximum 10 requests per minute.",
          retryAfterMs: rateLimit.resetMs,
        },
        {
          status: 429,
          headers: {
            "Retry-After": Math.ceil(rateLimit.resetMs / 1000).toString(),
          },
        }
      );
    }

    const body = (await request.json()) as Partial<AskRequestBody>;
    if (!body.question || body.question.trim().length === 0) {
      return NextResponse.json(
        { error: "missing_question" },
        { status: 400 },
      );
    }
    if (body.checkOnly && body.capturedAnswer) {
      return NextResponse.json(
        { error: "checkOnly and capturedAnswer are mutually exclusive" },
        { status: 400 },
      );
    }

    const question = body.question.trim();
    const category = body.category ?? null;

    // Step 1 - Check internal bank first (always, no cost): embed the
    // question, then search via pgvector cosine similarity.
    let embedding: number[];
    try {
      embedding = await generateEmbedding(question);
    } catch (error) {
      console.error("embedding generation failed", error);
      return NextResponse.json({ error: "embedding_failed" }, { status: 502 });
    }
    const vector = toPgVector(embedding);

    // ---------- checkOnly: read-only bank check for the browser
    // extension's before-send interception. Never saves anything, and
    // never falls through to Mesh/Gemini on a miss - a check that goes
    // nowhere (message ends up going to the AI platform normally)
    // shouldn't burn API credits generating an answer nobody sees. ----------
    if (body.checkOnly) {
      let pastMatches: PastMatch[];
      try {
        pastMatches = await findPastMatches(question, vector, category);
      } catch {
        return NextResponse.json({ error: "match_failed" }, { status: 500 });
      }

      if (pastMatches.length === 0) {
        const response: AskCheckResponse = { matchCount: 0, isSynthesized: false };
        return NextResponse.json(response);
      }

      try {
        const answer = await synthesizeAnswer(question, pastMatches);
        const response: AskCheckResponse = {
          matchCount: pastMatches.length,
          isSynthesized: true,
          answer,
        };
        return NextResponse.json(response);
      } catch (error) {
        console.error("checkOnly synthesis failed", error);
        return NextResponse.json({ error: "generation_failed" }, { status: 502 });
      }
    }

    // ---------- capturedAnswer: the browser extension captured
    // ChatGPT/Claude/Gemini's own response and the student opted to save
    // it. Use that text as-is - no matching, no synthesis, no generation,
    // since regenerating our own answer would defeat the point of saving
    // what the platform actually said. ----------
    const capturedAnswer = body.capturedAnswer?.trim();
    let answer: string;
    let isSynthesized: boolean;
    let sourceProvider: AnswerSourceProvider;
    let matchCount = 0;
    // Populated only when isSynthesized - the past-answer ids fed into this
    // synthesis, for the provenance record recorded further down.
    let sourceAnswerIds: string[] = [];
    // Populated only when isSynthesized and there were enough prior answers
    // for the evidence badge to be meaningful - see summarizeBankEvidence.
    let bankEvidence: BankEvidence | null = null;

    if (capturedAnswer) {
      answer = capturedAnswer;
      isSynthesized = false;
      sourceProvider = "extension_capture";
    } else {
      // Step 2 - If the bank has matches, synthesize from them and skip
      // steps 3-4 entirely. Otherwise fall through to the no-match fallback
      // chain (steps 3-4, inside generateFreshAnswerWithFallback): Groq
      // first, then Hugging Face, then direct Gemini, then Mesh API as a
      // last resort, so the student always gets an answer either way.
      // synthesizeAnswer uses the same chain (see answer-generation.ts)
      // rather than being Gemini-only, for the same reason.
      let pastMatches: PastMatch[];
      try {
        pastMatches = await findPastMatches(question, vector, category);
      } catch {
        return NextResponse.json({ error: "match_failed" }, { status: 500 });
      }
      matchCount = pastMatches.length;
      isSynthesized = pastMatches.length > 0;

      try {
        if (isSynthesized) {
          answer = await synthesizeAnswer(question, pastMatches);
          sourceProvider = "internal_synthesis";
          sourceAnswerIds = collectSourceAnswerIds(pastMatches);
          bankEvidence = summarizeBankEvidence(pastMatches);
        } else {
          const fallbackResult = await generateFreshAnswerWithFallback(question);
          answer = fallbackResult.answer;
          sourceProvider = fallbackResult.sourceProvider;
        }
      } catch (error) {
        console.error("answer generation failed", error);
        return NextResponse.json({ error: "generation_failed" }, { status: 502 });
      }
    }

    // Step 5 - Save & respond. User-scoped client for every write here, so
    // RLS keeps enforcing that everything really belongs to this user.
    const client = createUserScopedClient(token);

    // Conversation: reuse the caller's id if it's genuinely theirs (RLS
    // returns nothing for someone else's id, which is treated the same as
    // no id given - not an error), otherwise this is the first question of
    // a new session, so start one.
    let conversationId = body.conversationId ?? null;
    if (conversationId) {
      const { data: existingConversation } = await client
        .from("conversations")
        .select("id")
        .eq("id", conversationId)
        .maybeSingle();
      if (!existingConversation) {
        conversationId = null;
      }
    }
    if (!conversationId) {
      const { data: newConversation, error: conversationInsertError } = await client
        .from("conversations")
        .insert({ user_id: user.id })
        .select("id")
        .single();

      if (conversationInsertError || !newConversation) {
        console.error("conversation insert failed", conversationInsertError);
        return NextResponse.json({ error: "save_failed" }, { status: 500 });
      }
      conversationId = newConversation.id;
    }

    const { data: savedQuestion, error: questionInsertError } = await client
      .from("questions")
      .insert({
        user_id: user.id,
        text: question,
        embedding: vector,
        category,
        conversation_id: conversationId,
      })
      .select("id")
      .single();

    if (questionInsertError || !savedQuestion) {
      console.error("question insert failed", questionInsertError);
      return NextResponse.json({ error: "save_failed" }, { status: 500 });
    }

    const { data: savedAnswer, error: answerInsertError } = await client
      .from("answers")
      .insert({
        question_id: savedQuestion.id,
        text: answer,
        is_synthesized: isSynthesized,
        status: "accepted",
        source_provider: sourceProvider,
      })
      .select("id")
      .single();

    if (answerInsertError || !savedAnswer) {
      console.error("answer insert failed", answerInsertError);
      return NextResponse.json({ error: "save_failed" }, { status: 500 });
    }

    // Topic-bucket assignment: immediately user-visible ("🔗 Linked to: …"
    // in the chat UI), so this is awaited inline rather than deferred via
    // after() the way the signals below are - unlike those, this isn't a
    // side channel, it's part of what the response actually reports.
    const { bucketId, bucketLabel } = await assignQuestionToBucket({
      client,
      conversationId,
      questionId: savedQuestion.id,
      queryEmbedding: vector,
    });

    // Implicit feedback: check whether this user just re-asked something
    // near-identical to a question of theirs from the last 15 minutes -
    // this applies just as well to a captured answer (e.g. they asked
    // Kwellix, weren't satisfied, then asked ChatGPT the same thing and
    // saved that instead). Scheduled via after() so it runs post-response
    // and never adds latency to what the student sees - reuses the
    // embedding already computed above instead of paying for a second one.
    after(() => {
      detectAndLinkRepeatQuestion({
        client,
        newQuestionId: savedQuestion.id,
        newAnswerId: savedAnswer.id,
        queryEmbedding: vector,
        category,
      }).catch((error) => {
        console.error("repeat-question detection failed", error);
      });
    });

    // Confidence-system provenance: record which bank answers fed this
    // synthesis so resolve_confidence_signals can later reward the ones
    // that quietly kept working and penalize ones that keep failing across
    // different students. Cross-user by nature (source answers usually
    // belong to someone else), so this runs admin-side, not on the
    // user-scoped client. No-op for fresh/captured answers - there's
    // nothing to attribute provenance to.
    if (isSynthesized) {
      after(() => {
        supabaseAdmin
          .rpc("record_answer_matches", {
            resulting_answer_id: savedAnswer.id,
            source_answer_ids: sourceAnswerIds,
            matched_user_id: user.id,
          })
          .then(({ error }) => {
            if (error) console.error("record_answer_matches failed", error);
          });
      });
    }

    // Opportunistic on-read sweep (silent success / repeated cross-user
    // failure / decay) - see resolve_confidence_signals. Runs on every
    // request rather than a dedicated cron job; cheap, since the partial
    // index on answer_matches keeps the pending set small.
    after(() => {
      supabaseAdmin.rpc("resolve_confidence_signals").then(({ error }) => {
        if (error) console.error("resolve_confidence_signals failed", error);
      });
    });

    // Never echo back matched questions/answers or any identifying data -
    // only the final synthesized/generated/captured text goes to the client.
    const response: AskResponse = {
      questionId: savedQuestion.id,
      answerId: savedAnswer.id,
      answer,
      isSynthesized,
      matchCount,
      sourceProvider,
      conversationId,
      bucketId,
      bucketLabel,
      ...(bankEvidence ? { bankEvidence } : {}),
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("POST /api/ask failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
