import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

type Client = SupabaseClient<Database>;

// How similar a question has to be to the student's own recent question to
// count as "probably the same thing asked again" - deliberately higher than
// the cross-user SIMILARITY_THRESHOLD in /api/ask, since this is an
// automatic, unconfirmed signal rather than an explicit down vote.
const REPEAT_SIMILARITY_THRESHOLD = 0.85;
const CONFIDENCE_DECAY = 0.5;
const CONFIDENCE_FLOOR = 0.05;

export interface RepeatDetectionInput {
  client: Client;
  newQuestionId: string;
  newAnswerId: string;
  /** The pgvector literal already computed for the main /api/ask flow - reused, not recomputed. */
  queryEmbedding: string;
  category: string | null;
}

/**
 * Implicit feedback: if the same user asked a near-duplicate question within
 * the last 15 minutes (see match_own_recent_questions), the earlier answer
 * probably didn't satisfy them even though nobody clicked down vote. Lowers
 * its confidence, flags it, and links the new answer back to it the same
 * way an explicit correction would - without ever deleting the old row.
 */
export async function detectAndLinkRepeatQuestion({
  client,
  newQuestionId,
  newAnswerId,
  queryEmbedding,
  category,
}: RepeatDetectionInput): Promise<void> {
  const { data: matches, error: matchError } = await client.rpc(
    "match_own_recent_questions",
    { query_embedding: queryEmbedding, match_count: 5, filter_category: category ?? undefined },
  );

  if (matchError) {
    console.error("match_own_recent_questions failed", matchError);
    return;
  }

  const earlierMatch = (matches ?? [])
    .filter((match) => match.id !== newQuestionId)
    .find((match) => match.similarity >= REPEAT_SIMILARITY_THRESHOLD);

  if (!earlierMatch) return;

  const { data: earlierAnswer, error: answerError } = await client
    .from("answers")
    .select("id, confidence")
    .eq("question_id", earlierMatch.id)
    .eq("status", "accepted")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (answerError) {
    console.error("fetching earlier answer for repeat detection failed", answerError);
    return;
  }
  if (!earlierAnswer) return;

  const nextConfidence = Math.max(earlierAnswer.confidence * CONFIDENCE_DECAY, CONFIDENCE_FLOOR);

  const { error: updateOldError } = await client
    .from("answers")
    .update({
      possibly_unsatisfying: true,
      confidence: nextConfidence,
      status: "superseded",
    })
    .eq("id", earlierAnswer.id);

  if (updateOldError) {
    console.error("marking earlier answer possibly_unsatisfying failed", updateOldError);
    return;
  }

  const { error: linkError } = await client
    .from("answers")
    .update({ supersedes_answer_id: earlierAnswer.id })
    .eq("id", newAnswerId);

  if (linkError) {
    console.error("linking new answer to earlier one failed", linkError);
  }
}
