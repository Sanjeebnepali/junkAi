"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Header } from "@/components/Header";
import { QuestionInput } from "@/components/QuestionInput";
import { AnswerDisplay, type AnswerDisplayStatus } from "@/components/AnswerDisplay";
import type { AskResponse } from "@/lib/types";

interface AnswerState {
  status: AnswerDisplayStatus;
  text?: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<AnswerState>({ status: "empty" });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/login");
        return;
      }
      setCheckingSession(false);
    });
  }, [router]);

  async function handleAsk() {
    setAnswer({ status: "loading" });

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      router.replace("/login");
      return;
    }

    const response = await fetch("/api/ask", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ question }),
    });

    if (!response.ok) {
      setAnswer({ status: "populated", text: "Something went wrong. Try again." });
      return;
    }

    const result = (await response.json()) as AskResponse;
    const text = result.matched
      ? `Found ${result.matches.length} similar question(s) already in the bank.`
      : "No similar questions yet — yours has been saved for future matches.";

    setAnswer({ status: "populated", text });
    setQuestion("");
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (checkingSession) {
    return null;
  }

  return (
    <div className="flex min-h-full flex-1 flex-col items-center">
      <Header
        action={
          <button
            type="button"
            onClick={handleSignOut}
            className="font-mono text-xs text-ink-muted underline"
          >
            Sign out
          </button>
        }
      />
      <main className="flex w-full max-w-2xl flex-1 flex-col gap-4 px-6 py-12">
        <QuestionInput
          value={question}
          onChange={setQuestion}
          onSubmit={handleAsk}
          disabled={answer.status === "loading"}
        />
        <AnswerDisplay status={answer.status} answer={answer.text} />
      </main>
    </div>
  );
}
