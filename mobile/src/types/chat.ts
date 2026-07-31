import type { AnswerSourceProvider } from '@/types/api';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  questionId?: string;
  answerId?: string;
  pending?: boolean;
  sourceProvider?: AnswerSourceProvider;
  /** Number of prior answers this was synthesized from - only known for a live ask, not history. */
  matchCount?: number;
  /** Which chat session this turn's question was saved under - see BucketControl. */
  conversationId?: string;
  bucketId?: string;
  bucketLabel?: string;
}
