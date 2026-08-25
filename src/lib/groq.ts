import "server-only";
import { ANSWER_SYSTEM_INSTRUCTION } from "@/lib/answer-prompt";

export const GROQ_TIMEOUT_MS = 10_000;

const GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions";
// Groq's free tier (no credit card, LPU hardware) - open-weight but
// reported to match o3-mini on code generation benchmarks, and answers
// arrive in well under a second in practice, so GROQ_TIMEOUT_MS is rarely
// the thing that actually ends a call. Spot-check this id against
// console.groq.com/docs/models before relying on it in prod - Groq's
// free-tier lineup has changed before and isn't guaranteed to stay put.
const GROQ_MODEL = "openai/gpt-oss-20b";

export class GroqApiError extends Error {}

interface GroqChatCompletionResponse {
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string };
}

/**
 * Groq (https://groq.com) - OpenAI-compatible chat/completions on their LPU
 * hardware. First tier in the fallback chain (see
 * generateWithFallbackChain in answer-generation.ts): a genuinely free,
 * code-competitive model with more daily headroom than Hugging Face's
 * serverless free tier, so most requests never need to touch anything
 * quota-limited at all.
 */
export async function generateAnswerViaGroq(prompt: string): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new GroqApiError("GROQ_API_KEY is not configured");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: "system", content: ANSWER_SYSTEM_INSTRUCTION },
          { role: "user", content: prompt },
        ],
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new GroqApiError(`Groq API timed out after ${GROQ_TIMEOUT_MS}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new GroqApiError(
      `Groq API responded with ${response.status}: ${errorBody.slice(0, 500)}`,
    );
  }

  const data = (await response.json()) as GroqChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new GroqApiError(data.error?.message ?? "Groq API returned no answer content");
  }
  return content.trim();
}
