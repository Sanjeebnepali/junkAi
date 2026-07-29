import "server-only";

export const MESH_TIMEOUT_MS = 10_000;

const MESH_CHAT_COMPLETIONS_URL = "https://api.meshapi.ai/v1/chat/completions";
// OpenAI-compatible "provider/model" identifier - Mesh's own documented
// default (https://developers.meshapi.ai/docs/guides/quickstart).
const MESH_MODEL = "openai/gpt-4o";

export class MeshApiError extends Error {}

/**
 * Races a promise against a timeout, rejecting with a clear message if the
 * promise hasn't settled in time. Generic on purpose. Belt-and-suspenders
 * with generateAnswerViaMesh's own AbortController below: that one cancels
 * the actual HTTP request; this one guarantees the caller never waits
 * longer than expected even if something downstream of fetch() hangs.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new MeshApiError(`${label} timed out after ${ms}ms`));
    }, ms);

    promise
      .then((value) => {
        clearTimeout(timeoutId);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timeoutId);
        reject(error);
      });
  });
}

interface MeshChatCompletionResponse {
  choices: {
    message: {
      content: string | null;
    };
  }[];
}

/**
 * Mesh API (https://developers.meshapi.ai) - an OpenAI-compatible LLM
 * gateway. Standard chat/completions request against api.meshapi.ai,
 * authenticated with the account-level "rsk_" key from MESH_API_KEY.
 */
export async function generateAnswerViaMesh(question: string): Promise<string> {
  const apiKey = process.env.MESH_API_KEY;
  if (!apiKey) {
    throw new MeshApiError("MESH_API_KEY is not configured");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), MESH_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(MESH_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MESH_MODEL,
        messages: [
          {
            role: "system",
            content:
              "You are a helpful coding tutor for students. Answer the question clearly and correctly. Respond with only the answer text, no preamble.",
          },
          { role: "user", content: question },
        ],
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new MeshApiError(`Mesh API timed out after ${MESH_TIMEOUT_MS}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new MeshApiError(
      `Mesh API responded with ${response.status}: ${errorBody.slice(0, 500)}`,
    );
  }

  const data = (await response.json()) as MeshChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new MeshApiError("Mesh API returned no answer content");
  }
  return content.trim();
}
