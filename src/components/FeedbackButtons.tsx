"use client";

import { useState } from "react";
import { getClientAccessToken } from "@/lib/supabase";
import type { FeedbackRequestBody, FeedbackResponse } from "@/lib/types";

interface FeedbackButtonsProps {
  questionId: string;
  answerId: string;
}

type CorrectionState = "idle" | "open" | "pending" | "success" | "error";

async function sendFeedback(
  body: FeedbackRequestBody,
): Promise<FeedbackResponse | null> {
  const token = await getClientAccessToken();
  if (!token) return null;

  const response = await fetch("/api/feedback", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) return null;
  return (await response.json()) as FeedbackResponse;
}

export function FeedbackButtons({ questionId, answerId }: FeedbackButtonsProps) {
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [votePending, setVotePending] = useState<"up" | "down" | null>(null);
  const [correctionState, setCorrectionState] = useState<CorrectionState>("idle");
  const [correctionText, setCorrectionText] = useState("");

  async function handleVote(action: "upvote" | "downvote") {
    const nextVote = action === "upvote" ? "up" : "down";
    setVotePending(nextVote);
    const result = await sendFeedback({ questionId, answerId, action });
    setVotePending(null);
    if (!result) return;

    setVote(nextVote);
    if (action === "downvote") {
      setCorrectionState("open");
    }
  }

  async function handleSubmitCorrection() {
    const text = correctionText.trim();
    if (!text) return;

    setCorrectionState("pending");
    const result = await sendFeedback({
      questionId,
      answerId,
      action: "correction",
      correctionText: text,
    });

    if (!result) {
      setCorrectionState("error");
      return;
    }
    setCorrectionState("success");
    setCorrectionText("");
  }

  const showCorrectionForm =
    correctionState === "open" ||
    correctionState === "pending" ||
    correctionState === "error";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => handleVote("upvote")}
          aria-pressed={vote === "up"}
          disabled={votePending !== null}
          className="rounded-sm border border-border bg-paper px-2 py-1 text-xs text-ink-faint hover:text-ink aria-pressed:border-ink aria-pressed:text-ink disabled:opacity-50"
        >
          👍
        </button>
        <button
          type="button"
          onClick={() => handleVote("downvote")}
          aria-pressed={vote === "down"}
          disabled={votePending !== null}
          className="rounded-sm border border-border bg-paper px-2 py-1 text-xs text-ink-faint hover:text-ink aria-pressed:border-ink aria-pressed:text-ink disabled:opacity-50"
        >
          👎
        </button>
      </div>

      {showCorrectionForm && (
        <div className="flex flex-col gap-1.5">
          <textarea
            value={correctionText}
            onChange={(event) => setCorrectionText(event.target.value)}
            placeholder="What should the answer have said?"
            rows={2}
            disabled={correctionState === "pending"}
            className="w-full rounded-md border border-border bg-paper px-2 py-1.5 font-mono text-xs text-ink placeholder:text-ink-faint disabled:opacity-50"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSubmitCorrection}
              disabled={
                correctionState === "pending" || correctionText.trim().length === 0
              }
              className="rounded-sm border border-ink bg-ink px-2 py-1 text-xs text-paper disabled:cursor-not-allowed disabled:opacity-40"
            >
              {correctionState === "pending" ? "Saving..." : "Save correction"}
            </button>
            {correctionState === "error" && (
              <span aria-live="polite" className="text-xs text-ink-faint">
                Couldn&apos;t save. Try again.
              </span>
            )}
          </div>
        </div>
      )}

      {correctionState === "success" && (
        <span aria-live="polite" className="text-xs text-ink-faint">
          ✓ Correction saved
        </span>
      )}
    </div>
  );
}
