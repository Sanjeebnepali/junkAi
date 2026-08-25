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
// extension, opted in after the fact - Kwellix didn't generate it.
// groq_gpt_oss/huggingface_qwen/gemini_direct/mesh_api are the shared
// fallback chain in that priority order (see generateWithFallbackChain),
// used for both fresh generation and bank synthesis.
export type AnswerSourceProvider =
  | "internal_synthesis"
  | "groq_gpt_oss"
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
  /**
   * Which chat session this question belongs to - omitted for the first
   * question of a session, in which case the server creates one and
   * returns its id. Sent on every subsequent ask in the same session so
   * bucket auto-assignment can compare against this conversation's other
   * buckets. Ignored on a checkOnly request, which never persists anything.
   */
  conversationId?: string;
}

/**
 * Short, derived-from-data summary of the bank matches behind a synthesized
 * answer - not a fresh AI call, just a read of the confidence scores/status
 * already sitting on the source answers. v1 intentionally skips generating
 * natural-language "why it didn't work" prose per answer (that would cost an
 * extra model call); it truncates the source text itself instead. Good
 * enough for "does this look worth trusting" at a glance, not a full report.
 * Only attached when there are >=2 prior answers - a single data point isn't
 * evidence of anything and would just be noise on the badge.
 */
export interface BankEvidence {
  /** Total distinct past answers that fed this synthesis, worked + unworked + unproven. */
  totalPriorAttempts: number;
  workedCount: number;
  notWorkedCount: number;
  /** Truncated snippet of the top-confidence answer, if any cleared the "worked" bar. */
  workedSnippet: string | null;
  /** Truncated snippets of up to 2 low-confidence answers, for "others tried this and it didn't help". */
  notWorkedSnippets: string[];
}

export interface AskResponse {
  questionId: string;
  answerId: string;
  answer: string;
  isSynthesized: boolean;
  matchCount: number;
  sourceProvider: AnswerSourceProvider;
  /** The session this question was saved under - see conversationId above. */
  conversationId: string;
  /** The topic cluster this question was auto-assigned to within conversationId. */
  bucketId: string;
  bucketLabel: string;
  /** Present only when isSynthesized and there were enough prior answers to be worth showing. */
  bankEvidence?: BankEvidence;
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
  /** Null for questions asked before bucket grouping existed - never backfilled. */
  conversationId: string | null;
  bucketId: string | null;
  bucketLabel: string | null;
}

export interface QuestionsResponse {
  questions: HistoryQuestion[];
}

/** Body for /api/bucket - moves a question into targetBucketId, or unlinks it into a new standalone bucket when null. */
export interface BucketRequestBody {
  questionId: string;
  targetBucketId: string | null;
}

export interface BucketResponse {
  success: boolean;
  questionId: string;
  bucketId: string;
  bucketLabel: string;
}

export interface UpdateQuestionRequestBody {
  isShareable: boolean;
}

export interface UpdateQuestionResponse {
  success: boolean;
  questionId: string;
  isShareable: boolean;
}

export interface DeleteQuestionResponse {
  success: boolean;
  questionId: string;
}

export interface DeleteAllQuestionsResponse {
  success: boolean;
  deletedCount: number;
}

/** Used by the browser extension to silently refresh its stored session without asking the student to reconnect. */
export interface RefreshTokenRequestBody {
  refreshToken: string;
}

export interface RefreshTokenResponse {
  accessToken: string;
  refreshToken: string;
}

/**
 * Used by the browser extension to log a question its category classifier
 * didn't recognize as one of Kwellix's coding categories (see
 * extension/category-classifier.js) - passive demand-tracking only, never
 * matched/synthesized/answered.
 */
export interface LogOffTopicRequestBody {
  question: string;
}

export interface LogOffTopicResponse {
  success: boolean;
}
