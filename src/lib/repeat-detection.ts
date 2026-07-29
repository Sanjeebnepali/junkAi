import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

type Client = SupabaseClient<Database>;

// How similar a question has to be to the student's own recent question to
// count as "probably the same thing asked again" - deliberately higher than
// the cross-user SIMILARITY_THRESHOLD in /api/ask, since this is an
// automatic, unconfirmed signal rather than an explicit down vote.
const REPEAT_SIMILARITY_THRESHOLD = 0.85;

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
 * probably didn't satisfy them even though nobody clicked down vote. The
 * confidence_score adjustment itself (old answer down, new answer up - it
 * solved what the last one didn't) happens atomically in apply_repeat_signal,
 * alongside the same possibly_unsatisfying/superseded/supersedes_answer_id
 * bookkeeping this already did - without ever deleting the old row.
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
    .select("id")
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

  const { error: signalError } = await client.rpc("apply_repeat_signal", {
    old_answer_id: earlierAnswer.id,
    new_answer_id: newAnswerId,
  });

  if (signalError) {
    console.error("apply_repeat_signal failed", signalError);
  }
}
