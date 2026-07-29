import "server-only";
import { gemini } from "@/lib/gemini";
import { generateAnswerViaMesh, withTimeout, MESH_TIMEOUT_MS } from "@/lib/mesh";
import { generateAnswerViaHuggingFace, HF_TIMEOUT_MS } from "@/lib/huggingface";
import { ANSWER_SYSTEM_INSTRUCTION } from "@/lib/answer-prompt";
import type { AnswerSourceProvider } from "@/lib/types";

// An alias, not a pinned version - Google rotates which model this points
// to, which avoids the model silently going stale for new accounts the way
// a hardcoded version number would (already bit us once in this project).
const ANSWER_MODEL = "gemini-flash-latest";

// Tiers shown to the model in synthesis - see synthesizeAnswer(). Deliberately
// asymmetric: it takes less negative evidence than positive to warn against
// an answer, since a wrong "fix" actively misleads a student while an
// unproven one is merely unremarkable.
const HIGH_CONFIDENCE_THRESHOLD = 3;
const LOW_CONFIDENCE_THRESHOLD = -3;

export interface PastAnswer {
  id: string;
  text: string;
  status: string;
  confidenceScore: number;
}

export interface PastMatch {
  questionText: string;
  answers: PastAnswer[];
}

async function generateText(prompt: string): Promise<string> {
  const response = await gemini.models.generateContent({
    model: ANSWER_MODEL,
    contents: prompt,
    config: { systemInstruction: ANSWER_SYSTEM_INSTRUCTION },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned no answer text");
  }
  return text.trim();
}

export async function generateFreshAnswer(question: string): Promise<string> {
  return generateText(`Question:
"""
${question}
"""`);
}

export interface FreshAnswerResult {
  answer: string;
  sourceProvider: Extract<
    AnswerSourceProvider,
    "huggingface_qwen" | "gemini_direct" | "mesh_api"
  >;
}

/**
 * No-match fallback chain, in priority order: Hugging Face's Qwen2.5-Coder
 * (fast, code-specialized) -> direct Gemini -> Mesh API as a last resort.
 * Each provider's failure is only ever logged server-side, never surfaced
 * individually to the student - they either get an answer from whichever
 * provider worked, or, if all three are down, one clear error instead of a
 * raw stack trace or a silently empty response.
 */
export async function generateFreshAnswerWithFallback(
  question: string,
): Promise<FreshAnswerResult> {
  try {
    const answer = await withTimeout(
      generateAnswerViaHuggingFace(question),
      HF_TIMEOUT_MS,
      "Hugging Face API",
    );
    return { answer, sourceProvider: "huggingface_qwen" };
  } catch (error) {
    console.warn("[answer-fallback] Hugging Face failed, falling back to direct Gemini", error);
  }

  try {
    const answer = await generateFreshAnswer(question);
    return { answer, sourceProvider: "gemini_direct" };
  } catch (error) {
    console.warn("[answer-fallback] Gemini direct failed, falling back to Mesh API", error);
  }

  try {
    const answer = await withTimeout(
      generateAnswerViaMesh(question),
      MESH_TIMEOUT_MS,
      "Mesh API",
    );
    return { answer, sourceProvider: "mesh_api" };
  } catch (error) {
    console.error("[answer-fallback] all providers failed", error);
    throw new Error(
      "All answer providers are currently unavailable. Please try again in a moment.",
    );
  }
}

function confidenceLabel(score: number): string {
  if (score >= HIGH_CONFIDENCE_THRESHOLD) return "HIGH CONFIDENCE";
  if (score <= LOW_CONFIDENCE_THRESHOLD) return "LOW CONFIDENCE - known not to work";
  return "unproven";
}

export async function synthesizeAnswer(
  question: string,
  matches: PastMatch[],
): Promise<string> {
  const context = matches
    .map((match, index) => {
      // Highest-confidence answers first, so the model sees the likely fix
      // before anything unproven or known-bad, not just source order.
      const sortedAnswers = [...match.answers].sort(
        (a, b) => b.confidenceScore - a.confidenceScore,
      );
      const answerLines = sortedAnswers
        .map((answer) => `  - [${confidenceLabel(answer.confidenceScore)}] ${answer.text}`)
        .join("\n");
      return `Past question ${index + 1}: "${match.questionText}"\n${answerLines}`;
    })
    .join("\n\n");

  return generateText(`New question:
"""
${question}
"""

Prior attempts from similar past questions. Confidence is earned from real behavior across every student who saw each answer (repeat-question patterns, silent success, votes) - it is not one person's opinion, so weigh it accordingly:

${context}

If you notice any names, student IDs, email addresses, or other identifying details in the source material, do not include them in your answer.`);
}
