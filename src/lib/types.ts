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

export interface Answer {
  id: string;
  question_id: string;
  text: string;
  is_synthesized: boolean;
  status: "accepted" | "rejected" | "superseded";
  upvotes: number;
  downvotes: number;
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
}

export interface AskResponse {
  matched: boolean;
  question: Question;
  matches: QuestionMatch[];
}

export interface SynthesizeRequestBody {
  questionId: string;
  question: string;
  matches: QuestionMatch[];
}

export interface SynthesizeResponse {
  answer: string;
}

export interface FeedbackRequestBody {
  answerId: string;
  vote: "up" | "down";
  followUp?: string;
}

export interface FeedbackResponse {
  success: boolean;
}
