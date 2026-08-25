// Mirrors the request/response shapes in src/lib/types.ts on the web app -
// duplicated rather than shared via a package (see the mobile app's plan:
// sibling folder, no monorepo tooling). Keep these in sync by hand if the
// web app's API contracts change; they rarely do.

export type AnswerStatus = 'accepted' | 'rejected' | 'superseded';

export type AnswerSourceProvider =
  | 'internal_synthesis'
  | 'huggingface_qwen'
  | 'mesh_api'
  | 'gemini_direct'
  | 'extension_capture';

export interface AskRequestBody {
  question: string;
  category?: string;
  /** Omitted for the first question of a session - the server creates one and returns its id. */
  conversationId?: string;
}

/** "N others hit this, M worked" evidence, derived from confidence scores on the source answers - no extra model call. Present only when isSynthesized and there were >=2 prior answers. */
export interface BankEvidence {
  totalPriorAttempts: number;
  workedCount: number;
  notWorkedCount: number;
  workedSnippet: string | null;
  notWorkedSnippets: string[];
}

export interface AskResponse {
  questionId: string;
  answerId: string;
  answer: string;
  isSynthesized: boolean;
  matchCount: number;
  sourceProvider: AnswerSourceProvider;
  conversationId: string;
  bucketId: string;
  bucketLabel: string;
  bankEvidence?: BankEvidence;
}

export type FeedbackAction = 'upvote' | 'downvote' | 'correction';

export interface FeedbackRequestBody {
  questionId: string;
  answerId: string;
  action: FeedbackAction;
  correctionText?: string;
}

export interface FeedbackResponse {
  success: boolean;
  answerId: string;
  status: AnswerStatus;
  upvotes?: number;
  downvotes?: number;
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
