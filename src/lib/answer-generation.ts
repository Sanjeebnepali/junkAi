import "server-only";
import { gemini } from "@/lib/gemini";
import { generateAnswerViaMesh, withTimeout, MESH_TIMEOUT_MS } from "@/lib/mesh";
import type { AnswerSourceProvider } from "@/lib/types";

// An alias, not a pinned version - Google rotates which model this points
// to, which avoids the model silently going stale for new accounts the way
// a hardcoded version number would (already bit us once in this project).
const ANSWER_MODEL = "gemini-flash-latest";

export interface PastAnswer {
  text: string;
  status: string;
}

export interface PastMatch {
  questionText: string;
  answers: PastAnswer[];
}

async function generateText(prompt: string): Promise<string> {
  const response = await gemini.models.generateContent({
    model: ANSWER_MODEL,
    contents: prompt,
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned no answer text");
  }
  return text.trim();
}

export async function generateFreshAnswer(question: string): Promise<string> {
  return generateText(`You are a helpful coding tutor for students. Answer the following question clearly and correctly.

Question:
"""
${question}
"""

Respond with only the answer text, no preamble.`);
}

export interface FreshAnswerResult {
  answer: string;
  sourceProvider: Extract<AnswerSourceProvider, "mesh_api" | "gemini_direct">;
}

/**
 * No-match fallback chain: try Mesh API first (10s cap), and if it fails,
 * times out, or errors for any reason, fall back to direct Gemini so the
 * student never sees a failure - they just get an answer, and the app
 * doesn't care which provider generated it. The Mesh failure itself is
 * only ever logged server-side (see [mesh-fallback] below), never surfaced
 * to the client, so it can be monitored over time without alarming anyone.
 */
export async function generateFreshAnswerWithFallback(
  question: string,
): Promise<FreshAnswerResult> {
  try {
    const answer = await withTimeout(
      generateAnswerViaMesh(question),
      MESH_TIMEOUT_MS,
      "Mesh API",
    );
    return { answer, sourceProvider: "mesh_api" };
  } catch (error) {
    console.warn("[mesh-fallback] Mesh API failed, falling back to direct Gemini", error);
    const answer = await generateFreshAnswer(question);
    return { answer, sourceProvider: "gemini_direct" };
  }
}

export async function synthesizeAnswer(
  question: string,
  matches: PastMatch[],
): Promise<string> {
  const context = matches
    .map((match, index) => {
      const answerLines = match.answers
        .map((answer) => `  - [${answer.status}] ${answer.text}`)
        .join("\n");
      return `Past question ${index + 1}: "${match.questionText}"\n${answerLines}`;
    })
    .join("\n\n");

  return generateText(`You are synthesizing a single, correct answer to a student's coding question using prior attempts from a shared answer bank.

New question:
"""
${question}
"""

Prior attempts from similar past questions (some marked "rejected" by the student who received them - a rejection does not mean the content is useless; it may still contain the missing piece for THIS question, so consider all of them):

${context}

Instructions:
- Write ONE clean, correct, final answer to the new question above.
- Freely draw on useful information from ANY prior attempt, including ones marked "rejected" - extract whatever is actually correct or useful from them, don't dismiss them just because of their status.
- If you notice any names, student IDs, email addresses, or other identifying details in the source material, do not include them in your answer.
- Respond with only the final answer text, no preamble, no meta-commentary about the sources.`);
}
