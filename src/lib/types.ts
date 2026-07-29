// Shared request/response contracts for the /api routes. Framework-agnostic
// on purpose so a future React Native or native mobile client can import
// these directly instead of re-declaring them.

export interface Question {
  id: string;
  user_id: string | null;
  text: string;
  category: string | null;
  created_at: string;
}

export type AnswerStatus = "accepted" | "rejected" | "superseded";

// Which path generated an answer - null for student-authored corrections,
// which have no AI provider to attribute. extension_capture is an answer
// captured from ChatGPT/Claude/Gemini's own response via the browser
// extension, opted in after the fact - JunkAi didn't generate it.
// huggingface_qwen/gemini_direct/mesh_api are the fresh-generation fallback
// chain in that priority order (see generateFreshAnswerWithFallback).
export type AnswerSourceProvider =
  | "internal_synthesis"
  | "huggingface_qwen"
  | "mesh_api"
  | "gemini_direct"
  | "extension_capture";

export interface Answer {
  id: string;
  question_id: string;
  text: string;
  is_synthesized: boolean;
  status: AnswerStatus;
  upvotes: number;
  downvotes: number;
  possibly_unsatisfying: boolean;
  confidence_score: number;
  confidence_updated_at: string;
  supersedes_answer_id: string | null;
  source_provider: AnswerSourceProvider | null;
  created_at: string;
}

export interface QuestionMatch {
  id: string;
  text: string;
  category: string | null;
  similarity: number;
}

export interface AskRequestBody {
  question: string;
  category?: string;
  /**
   * Read-only bank check (used by the browser extension's before-send
   * check) - embeds and matches as usual, synthesizes if there's a match,
   * but never saves anything and never falls through to Mesh/Gemini on a
   * miss. Mutually exclusive with capturedAnswer.
   */
  checkOnly?: boolean;
  /**
   * Save this externally-sourced answer text as-is (e.g. captured from
   * ChatGPT/Claude/Gemini's own response by the browser extension) instead
   * of generating one. Skips matching/synthesis/generation entirely.
   * Mutually exclusive with checkOnly.
   */
  capturedAnswer?: string;
}

export interface AskResponse {
  questionId: string;
  answerId: string;
  answer: string;
  isSynthesized: boolean;
  matchCount: number;
  sourceProvider: AnswerSourceProvider;
}

/** Response shape for a checkOnly request - nothing is saved, so there's no questionId/answerId. */
export interface AskCheckResponse {
  matchCount: number;
  isSynthesized: boolean;
  /** Present only when matchCount > 0. */
  answer?: string;
}

export interface SynthesizeRequestBody {
  questionId: string;
  question: string;
  matches: QuestionMatch[];
}

export interface SynthesizeResponse {
  answer: string;
}

export type FeedbackAction = "upvote" | "downvote" | "correction";

export interface FeedbackRequestBody {
  questionId: string;
  answerId: string;
  action: FeedbackAction;
  /** Required when action is "correction" - the student's replacement answer text. */
  correctionText?: string;
}

export interface FeedbackResponse {
  success: boolean;
  answerId: string;
  status: AnswerStatus;
  /** Present only for upvote/downvote actions. */
  upvotes?: number;
  downvotes?: number;
  /** Present only for a "correction" action - the id of the newly created answer row. */
  newAnswerId?: string;
}

export interface HistoryAnswer {
  id: string;
  text: string;
  isSynthesized: boolean;
  status: AnswerStatus;
  createdAt: string;
  sourceProvider: AnswerSourceProvider | null;
}

export interface HistoryQuestion {
  id: string;
  text: string;
  category: string | null;
  createdAt: string;
  isShareable: boolean;
  answers: HistoryAnswer[];
}

export interface QuestionsResponse {
  questions: HistoryQuestion[];
}

export interface UpdateQuestionRequestBody {
  isShareable: boolean;
}

export interface UpdateQuestionResponse {
  success: boolean;
  questionId: string;
  isShareable: boolean;
}

/** Used by the browser extension to silently refresh its stored session without asking the student to reconnect. */
export interface RefreshTokenRequestBody {
  refreshToken: string;
}

export interface RefreshTokenResponse {
  accessToken: string;
  refreshToken: string;
}
