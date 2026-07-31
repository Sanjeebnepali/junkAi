import "server-only";
import type { AnswerSourceProvider, AnswerStatus, HistoryQuestion } from "@/lib/types";

// Shared shape for both /api/questions and /api/conversations/[id] - both
// select the same columns and need the identical Row -> HistoryQuestion
// transform, just scoped to a different filter.

export const HISTORY_SELECT_COLUMNS =
  "id, text, category, created_at, is_shareable, conversation_id, bucket_id, buckets(label), answers(id, text, is_synthesized, status, created_at, source_provider)";

export interface RawHistoryAnswer {
  id: string;
  text: string;
  is_synthesized: boolean;
  status: AnswerStatus;
  created_at: string;
  source_provider: AnswerSourceProvider | null;
}

export interface RawHistoryQuestion {
  id: string;
  text: string;
  category: string | null;
  created_at: string;
  is_shareable: boolean;
  conversation_id: string | null;
  bucket_id: string | null;
  // Embedded via the questions.bucket_id -> buckets.id foreign key, so
  // PostgREST returns a single nested object (or null), not an array.
  buckets: { label: string } | null;
  answers: RawHistoryAnswer[];
}

export function mapRawQuestionsToHistory(rows: RawHistoryQuestion[]): HistoryQuestion[] {
  return rows.map((question) => ({
    id: question.id,
    text: question.text,
    category: question.category,
    createdAt: question.created_at,
    isShareable: question.is_shareable,
    conversationId: question.conversation_id,
    bucketId: question.bucket_id,
    bucketLabel: question.buckets?.label ?? null,
    answers: [...question.answers]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((answer) => ({
        id: answer.id,
        text: answer.text,
        isSynthesized: answer.is_synthesized,
        status: answer.status,
        createdAt: answer.created_at,
        sourceProvider: answer.source_provider,
      })),
  }));
}
