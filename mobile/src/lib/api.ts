import { supabase } from '@/lib/supabase';
import type {
  AskRequestBody,
  AskResponse,
  BucketRequestBody,
  BucketResponse,
  DeleteAllQuestionsResponse,
  DeleteQuestionResponse,
  FeedbackRequestBody,
  FeedbackResponse,
  QuestionsResponse,
  UpdateQuestionResponse,
} from '@/types/api';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;

if (!API_BASE_URL) {
  throw new Error('Missing EXPO_PUBLIC_API_BASE_URL');
}

async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function authedFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('not_authenticated');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });

  if (!response.ok) {
    throw new Error(`request_failed_${response.status}`);
  }
  return response.json() as Promise<T>;
}

export function askQuestion(body: AskRequestBody): Promise<AskResponse> {
  return authedFetch<AskResponse>('/api/ask', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function sendFeedback(body: FeedbackRequestBody): Promise<FeedbackResponse> {
  return authedFetch<FeedbackResponse>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getQuestionHistory(): Promise<QuestionsResponse> {
  return authedFetch<QuestionsResponse>('/api/questions');
}

export function getConversation(conversationId: string): Promise<QuestionsResponse> {
  return authedFetch<QuestionsResponse>(`/api/conversations/${conversationId}`);
}

export function moveBucket(body: BucketRequestBody): Promise<BucketResponse> {
  return authedFetch<BucketResponse>('/api/bucket', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function setQuestionShareable(
  questionId: string,
  isShareable: boolean,
): Promise<UpdateQuestionResponse> {
  return authedFetch<UpdateQuestionResponse>(`/api/questions/${questionId}`, {
    method: 'PATCH',
    body: JSON.stringify({ isShareable }),
  });
}

export function deleteQuestion(questionId: string): Promise<DeleteQuestionResponse> {
  return authedFetch<DeleteQuestionResponse>(`/api/questions/${questionId}`, {
    method: 'DELETE',
  });
}

export function deleteAllQuestions(): Promise<DeleteAllQuestionsResponse> {
  return authedFetch<DeleteAllQuestionsResponse>('/api/questions', {
    method: 'DELETE',
  });
}
