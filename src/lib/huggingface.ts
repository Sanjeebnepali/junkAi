import "server-only";
import { ANSWER_SYSTEM_INSTRUCTION } from "@/lib/answer-prompt";

export const HF_TIMEOUT_MS = 10_000;

// The legacy per-model endpoint (api-inference.huggingface.co) has been
// retired - confirmed live (DNS doesn't even resolve for it anymore).
// router.huggingface.co is Hugging Face's current unified "Inference
// Providers" gateway, OpenAI-compatible chat/completions shape.
const HF_ROUTER_URL = "https://router.huggingface.co/v1/chat/completions";
const HF_MODEL = "Qwen/Qwen2.5-Coder-32B-Instruct";
const HF_MAX_TOKENS = 512;
// Kept short enough that one retry still lands inside the caller's overall
// HF_TIMEOUT_MS budget alongside the two network round trips it costs.
const HF_MODEL_LOAD_RETRY_DELAY_MS = 3_000;

export class HuggingFaceApiError extends Error {}

interface HFChatCompletionResponse {
  choices?: { message?: { content?: string | null } }[];
  error?: string;
}

async function requestCompletion(
  question: string,
  context: string | undefined,
  apiKey: string,
): Promise<{ status: number; body: HFChatCompletionResponse }> {
  const response = await fetch(HF_ROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: HF_MODEL,
      messages: [
        { role: "system", content: ANSWER_SYSTEM_INSTRUCTION },
        { role: "user", content: context ? `${context}\n\n${question}` : question },
      ],
      max_tokens: HF_MAX_TOKENS,
    }),
  });

  const body = (await response.json().catch(() => ({}))) as HFChatCompletionResponse;
  return { status: response.status, body };
}

/**
 * Hugging Face's Inference Providers router - OpenAI-compatible
 * chat/completions, routed to Qwen2.5-Coder-32B-Instruct. A model/provider
 * combination that isn't warm yet can answer with HTTP 503 instead of a
 * completion - retried once after a short delay instead of treating that
 * the same as a real failure, since a model that's briefly cold will
 * usually succeed on the second try. Anything else (auth failure, timeout,
 * a second cold-start response) is left to the caller's Gemini/Mesh
 * fallback.
 */
export async function generateAnswerViaHuggingFace(
  question: string,
  context?: string,
): Promise<string> {
  const apiKey = process.env.HUGGINGFACE_API_KEY;
  if (!apiKey) {
    throw new HuggingFaceApiError("HUGGINGFACE_API_KEY is not configured");
  }

  let { status, body } = await requestCompletion(question, context, apiKey);

  if (status === 503) {
    await new Promise((resolve) => setTimeout(resolve, HF_MODEL_LOAD_RETRY_DELAY_MS));
    ({ status, body } = await requestCompletion(question, context, apiKey));
  }

  const text = body.choices?.[0]?.message?.content?.trim();
  if (status !== 200 || !text) {
    const detail = body.error ?? `HTTP ${status}`;
    throw new HuggingFaceApiError(`Hugging Face API failed: ${detail}`);
  }

  return text;
}
