"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import type { FeedbackRequestBody } from "@/lib/types";

interface FeedbackButtonsProps {
  answerId: string;
}

export function FeedbackButtons({ answerId }: FeedbackButtonsProps) {
  const [vote, setVote] = useState<"up" | "down" | null>(null);

  async function sendFeedback(nextVote: "up" | "down") {
    setVote(nextVote);

    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;

    const body: FeedbackRequestBody = { answerId, vote: nextVote };
    await fetch("/api/feedback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  }

  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => sendFeedback("up")}
        aria-pressed={vote === "up"}
        className="rounded-none border border-border px-3 py-1 font-mono text-sm text-ink aria-pressed:border-ink"
      >
        👍
      </button>
      <button
        type="button"
        onClick={() => sendFeedback("down")}
        aria-pressed={vote === "down"}
        className="rounded-none border border-border px-3 py-1 font-mono text-sm text-ink aria-pressed:border-ink"
      >
        👎
      </button>
    </div>
  );
}
