import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { AnswerStatus } from "@/lib/types";

type Client = SupabaseClient<Database>;

export interface VoteResult {
  answerId: string;
  status: AnswerStatus;
  upvotes: number;
  downvotes: number;
}

export async function applyVote(
  client: Client,
  voteKind: "upvote" | "downvote",
  answerId: string,
): Promise<VoteResult | null> {
  const { data, error } = await client.rpc("apply_answer_vote", {
    target_answer_id: answerId,
    vote_kind: voteKind,
  });

  if (error) {
    console.error("apply_answer_vote failed", error);
    throw error;
  }

  const row = data?.[0];
  if (!row) return null;

  return {
    answerId: row.id,
    status: row.status,
    upvotes: row.upvotes,
    downvotes: row.downvotes,
  };
}

export interface CorrectionResult {
  newAnswerId: string;
}

const CORRECTION_NOT_OWNED_ERROR = "old_answer_not_found_or_not_owned";

export async function applyCorrection(
  client: Client,
  questionId: string,
  oldAnswerId: string,
  correctionText: string,
): Promise<CorrectionResult | null> {
  const { data, error } = await client.rpc("apply_answer_correction", {
    target_question_id: questionId,
    target_old_answer_id: oldAnswerId,
    correction_text: correctionText,
  });

  if (error) {
    if (error.message?.includes(CORRECTION_NOT_OWNED_ERROR)) {
      return null;
    }
    console.error("apply_answer_correction failed", error);
    throw error;
  }

  const row = data?.[0];
  if (!row) return null;

  return { newAnswerId: row.id };
}
