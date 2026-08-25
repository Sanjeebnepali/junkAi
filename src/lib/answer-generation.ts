import "server-only";
import { gemini } from "@/lib/gemini";
import { generateAnswerViaMesh, withTimeout, MESH_TIMEOUT_MS } from "@/lib/mesh";
import { generateAnswerViaHuggingFace, HF_TIMEOUT_MS } from "@/lib/huggingface";
import { generateAnswerViaGroq, GROQ_TIMEOUT_MS } from "@/lib/groq";
import { ANSWER_SYSTEM_INSTRUCTION } from "@/lib/answer-prompt";
import { sanitizeInputText, wrapInSandboxXml } from "@/lib/sanitizer";
import type { AnswerSourceProvider, BankEvidence } from "@/lib/types";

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

export interface FreshAnswerResult {
  answer: string;
  sourceProvider: Extract<
    AnswerSourceProvider,
    "groq_gpt_oss" | "huggingface_qwen" | "gemini_direct" | "mesh_api"
  >;
}

/**
 * Shared 4-tier fallback chain, in priority order: Groq's gpt-oss-20b (free,
 * no credit card, LPU-fast, and reported to match o3-mini on code
 * generation - the strongest free option available, so it goes first) ->
 * Hugging Face's Qwen2.5-Coder (also free, code-specialized, a different
 * provider so a Groq outage doesn't take the whole free tier down with it)
 * -> direct Gemini (critically, NOT the free options above - subject to
 * Gemini's own shared generateContent quota) -> Mesh API as a last resort.
 * Used for both no-match fresh generation (generateFreshAnswerWithFallback)
 * and bank synthesis (synthesizeAnswer, below) - synthesis runs on every
 * bank hit and used to be Gemini-only with no fallback at all, making it
 * the single biggest consumer of that shared daily cap even though the
 * whole point of a match is to be the cheap path. Each provider's failure
 * is only ever logged server-side, never surfaced individually to the
 * student - they either get an answer from whichever provider worked, or,
 * if all four are down, one clear error instead of a raw stack trace or a
 * silently empty response.
 */
async function generateWithFallbackChain(prompt: string): Promise<FreshAnswerResult> {
  try {
    const answer = await withTimeout(
      generateAnswerViaGroq(prompt),
      GROQ_TIMEOUT_MS,
      "Groq API",
    );
    return { answer, sourceProvider: "groq_gpt_oss" };
  } catch (error) {
    console.warn("[answer-fallback] Groq failed, falling back to Hugging Face", error);
  }

  try {
    const answer = await withTimeout(
      generateAnswerViaHuggingFace(prompt),
      HF_TIMEOUT_MS,
      "Hugging Face API",
    );
    return { answer, sourceProvider: "huggingface_qwen" };
  } catch (error) {
    console.warn("[answer-fallback] Hugging Face failed, falling back to direct Gemini", error);
  }

  try {
    const answer = await generateText(prompt);
    return { answer, sourceProvider: "gemini_direct" };
  } catch (error) {
    console.warn("[answer-fallback] Gemini direct failed, falling back to Mesh API", error);
  }

  try {
    const answer = await withTimeout(
      generateAnswerViaMesh(prompt),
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

export async function generateFreshAnswerWithFallback(
  question: string,
): Promise<FreshAnswerResult> {
  return generateWithFallbackChain(`Question:
"""
${question}
"""`);
}

function confidenceLabel(score: number): string {
  if (score >= HIGH_CONFIDENCE_THRESHOLD) return "HIGH CONFIDENCE";
  if (score <= LOW_CONFIDENCE_THRESHOLD) return "LOW CONFIDENCE - known not to work";
  return "unproven";
}

const SNIPPET_MAX_LENGTH = 90;

/** First line (or first SNIPPET_MAX_LENGTH chars) of an answer, for the collapsed evidence badge - not a summary, just a truncation, so it costs nothing to produce. */
function toSnippet(text: string): string {
  const firstLine = text.trim().split("\n")[0].trim();
  return firstLine.length > SNIPPET_MAX_LENGTH
    ? `${firstLine.slice(0, SNIPPET_MAX_LENGTH).trimEnd()}…`
    : firstLine;
}

const MIN_ATTEMPTS_TO_SHOW_EVIDENCE = 2;
const MAX_NOT_WORKED_SNIPPETS = 2;

/**
 * Derives the "N others hit this, M worked" evidence badge purely from data
 * already on hand (confidence scores on the source answers) - no extra model
 * call, so it's free and instant. Returns null when there's fewer than
 * MIN_ATTEMPTS_TO_SHOW_EVIDENCE prior answers: a single data point isn't
 * evidence, it's noise, and showing a badge for it would undercut trust in
 * the feature the first time someone actually looks closely.
 */
export function summarizeBankEvidence(matches: PastMatch[]): BankEvidence | null {
  const allAnswers = matches.flatMap((match) => match.answers);
  if (allAnswers.length < MIN_ATTEMPTS_TO_SHOW_EVIDENCE) return null;

  const worked = allAnswers
    .filter((answer) => answer.confidenceScore >= HIGH_CONFIDENCE_THRESHOLD)
    .sort((a, b) => b.confidenceScore - a.confidenceScore);
  const notWorked = allAnswers
    .filter((answer) => answer.confidenceScore <= LOW_CONFIDENCE_THRESHOLD)
    .sort((a, b) => a.confidenceScore - b.confidenceScore);

  return {
    totalPriorAttempts: allAnswers.length,
    workedCount: worked.length,
    notWorkedCount: notWorked.length,
    workedSnippet: worked.length > 0 ? toSnippet(worked[0].text) : null,
    notWorkedSnippets: notWorked.slice(0, MAX_NOT_WORKED_SNIPPETS).map((answer) => toSnippet(answer.text)),
  };
}

export async function synthesizeAnswer(
  question: string,
  matches: PastMatch[],
): Promise<string> {
  const sanitizedQuestion = sanitizeInputText(question);
  const rawContext = matches
    .map((match, index) => {
      // Highest-confidence answers first, so the model sees the likely fix
      // before anything unproven or known-bad, not just source order.
      const sortedAnswers = [...match.answers].sort(
        (a, b) => b.confidenceScore - a.confidenceScore,
      );
      const answerLines = sortedAnswers
        .map((answer) => `  - [${confidenceLabel(answer.confidenceScore)}] ${sanitizeInputText(answer.text)}`)
        .join("\n");
      return `Past question ${index + 1}: "${sanitizeInputText(match.questionText)}"\n${answerLines}`;
    })
    .join("\n\n");

  const sandboxedContext = wrapInSandboxXml(rawContext);

  const prompt = `New question:
"""
${sanitizedQuestion}
"""

Prior attempts from similar past questions. Confidence is earned from real behavior across every user who saw each answer (repeat-question patterns, silent success, votes) - it is not one person's opinion, so weigh it accordingly:

${sandboxedContext}

If you notice any names, email addresses, or identifying details in the source material, do not include them in your answer.`;

  // Same fallback chain as fresh generation (see generateWithFallbackChain) -
  // synthesis runs on every bank hit, so leaving it Gemini-only would make
  // it the first thing to exhaust the shared daily cap, defeating the whole
  // point of having a cheap bank-match path. sourceProvider isn't threaded
  // back to the caller (every synthesis is still recorded as
  // "internal_synthesis" regardless of which model produced it - see
  // route.ts) but is worth knowing about here for debugging quota issues.
  const { answer, sourceProvider } = await generateWithFallbackChain(prompt);
  console.info(`[synthesis] answered via ${sourceProvider}`);
  return answer;
}
