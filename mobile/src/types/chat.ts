import type { AnswerSourceProvider, BankEvidence } from '@/types/api';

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
  /** "N others hit this, M worked" evidence - only present for a live synthesized ask with >=2 prior answers, not history. */
  bankEvidence?: BankEvidence;
  /** Which chat session this turn's question was saved under - see BucketControl. */
  conversationId?: string;
  bucketId?: string;
  bucketLabel?: string;
}
