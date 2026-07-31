import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

type Client = SupabaseClient<Database>;

// How similar a new question's embedding has to be to a conversation's
// existing bucket (compared against that bucket's representative question)
// to join it rather than start a new topic. Between the cross-user bank
// threshold (0.75, in /api/ask) and the near-duplicate repeat-detection
// threshold (0.85, in repeat-detection.ts) - a topic cluster should be
// looser than "basically the same question" but still a real match.
const BUCKET_SIMILARITY_THRESHOLD = 0.78;

export interface BucketAssignmentResult {
  bucketId: string;
  bucketLabel: string;
}

const QUESTION_NOT_FOUND_ERROR = "question_not_found";
const TARGET_BUCKET_INVALID_ERROR = "target_bucket_not_in_conversation";

/**
 * Moves a question into targetBucketId (or, when null, unlinks it into a
 * brand new standalone bucket) via move_question_to_bucket - the one place
 * bucket membership actually changes, shared by manual overrides
 * (/api/bucket) and fresh auto-assignment (assignQuestionToBucket below,
 * where there's no old bucket yet to clean up). Returns null for the
 * caller-triggered error cases (unknown question, or a target bucket from
 * a different conversation), throws on anything unexpected - same
 * convention as applyVote/applyCorrection in src/lib/feedback.ts.
 */
export async function moveQuestionToBucket(
  client: Client,
  questionId: string,
  targetBucketId: string | null,
): Promise<BucketAssignmentResult | null> {
  // target_bucket_id has no not-null constraint at the SQL level - a
  // default-null optional key in the generated type, not a nullable one -
  // so "unlink into a new bucket" is expressed by omitting the key
  // entirely rather than passing an explicit null.
  const { data, error } = await client.rpc("move_question_to_bucket", {
    target_question_id: questionId,
    ...(targetBucketId ? { target_bucket_id: targetBucketId } : {}),
  });

  if (error) {
    if (
      error.message?.includes(QUESTION_NOT_FOUND_ERROR) ||
      error.message?.includes(TARGET_BUCKET_INVALID_ERROR)
    ) {
      return null;
    }
    console.error("move_question_to_bucket failed", error);
    throw error;
  }

  const row = data?.[0];
  if (!row) return null;

  return { bucketId: row.bucket_id, bucketLabel: row.bucket_label };
}

export interface BucketAssignmentInput {
  client: Client;
  conversationId: string;
  questionId: string;
  /** The pgvector literal already computed for the main /api/ask flow - reused, not recomputed. */
  queryEmbedding: string;
}

/**
 * Assigns a freshly-inserted question (bucket_id still null) to a topic
 * bucket within its conversation: joins the nearest existing bucket if
 * it's a close enough match, otherwise starts a new one with this question
 * as its representative.
 */
export async function assignQuestionToBucket({
  client,
  conversationId,
  questionId,
  queryEmbedding,
}: BucketAssignmentInput): Promise<BucketAssignmentResult> {
  const { data: candidates, error: matchError } = await client.rpc(
    "find_matching_bucket",
    { target_conversation_id: conversationId, query_embedding: queryEmbedding },
  );

  if (matchError) {
    console.error("find_matching_bucket failed", matchError);
    throw matchError;
  }

  const bestMatch = candidates?.[0];
  const targetBucketId =
    bestMatch && bestMatch.similarity >= BUCKET_SIMILARITY_THRESHOLD ? bestMatch.id : null;

  const result = await moveQuestionToBucket(client, questionId, targetBucketId);
  if (!result) {
    throw new Error("bucket_assignment_failed");
  }
  return result;
}
