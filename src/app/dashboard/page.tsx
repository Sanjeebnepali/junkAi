"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { supabase, getClientAccessToken } from "@/lib/supabase";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { ChatThread } from "@/components/dashboard/ChatThread";
import { Composer } from "@/components/dashboard/Composer";
import { TryAsking } from "@/components/dashboard/TryAsking";
import type { ChatMessage } from "@/components/dashboard/chat-types";
import type {
  AskResponse,
  HistoryQuestion,
  QuestionsResponse,
  UpdateQuestionResponse,
} from "@/lib/types";
import "./dashboard.css";

function historyItemToMessages(item: HistoryQuestion): ChatMessage[] {
  return [
    { id: `${item.id}-q`, role: "user", text: item.text },
    ...item.answers.map((answer) => ({
      id: answer.id,
      role: "assistant" as const,
      text: answer.text,
      questionId: item.id,
      answerId: answer.id,
      sourceProvider: answer.sourceProvider ?? undefined,
    })),
  ];
}

export default function DashboardPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryQuestion[]>([]);
  const [activeQuestionIds, setActiveQuestionIds] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const session = data.session;
      if (!session) {
        router.replace("/login");
        return;
      }
      setUserEmail(session.user.email ?? null);
      setCheckingSession(false);

      const response = await fetch("/api/questions", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (response.ok) {
        const result = (await response.json()) as QuestionsResponse;
        setHistory(result.questions);
      }
    });
  }, [router]);

  async function handleAsk() {
    const askedText = question.trim();
    if (!askedText) return;

    const token = await getClientAccessToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: askedText,
    };
    const pendingId = crypto.randomUUID();
    // Append, not replace - keep every prior turn visible until the
    // student explicitly starts a new question, like a real chat panel.
    setMessages((prev) => [
      ...prev,
      userMessage,
      { id: pendingId, role: "assistant", text: "", pending: true },
    ]);
    setQuestion("");
    setSending(true);

    function resolvePending(patch: Partial<ChatMessage>) {
      setMessages((prev) =>
        prev.map((message) =>
          message.id === pendingId ? { ...message, ...patch, pending: false } : message,
        ),
      );
    }

    let result: AskResponse;
    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question: askedText, category: category ?? undefined }),
      });
      if (!response.ok) {
        throw new Error(`ask request failed with status ${response.status}`);
      }
      result = (await response.json()) as AskResponse;
    } catch (error) {
      console.error("ask failed", error);
      resolvePending({ text: "⚠ Something went wrong getting an answer. Please try again." });
      setSending(false);
      return;
    }

    resolvePending({
      text: result.answer,
      questionId: result.questionId,
      answerId: result.answerId,
      sourceProvider: result.sourceProvider,
      matchCount: result.matchCount,
    });
    setActiveQuestionIds((prev) => [...prev, result.questionId]);
    setSending(false);

    const createdAt = new Date().toISOString();
    setHistory((prev) => [
      {
        id: result.questionId,
        text: askedText,
        category,
        createdAt,
        isShareable: true,
        answers: [
          {
            id: result.answerId,
            text: result.answer,
            isSynthesized: result.isSynthesized,
            status: "accepted",
            createdAt,
            sourceProvider: result.sourceProvider,
          },
        ],
      },
      ...prev,
    ]);
  }

  async function handleToggleShareable(questionId: string, nextIsShareable: boolean) {
    const token = await getClientAccessToken();
    if (!token) {
      router.replace("/login");
      throw new Error("not_authenticated");
    }

    const response = await fetch(`/api/questions/${questionId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isShareable: nextIsShareable }),
    });

    if (!response.ok) {
      throw new Error("toggle_shareable_failed");
    }

    const result = (await response.json()) as UpdateQuestionResponse;
    setHistory((prev) =>
      prev.map((item) =>
        item.id === result.questionId
          ? { ...item, isShareable: result.isShareable }
          : item,
      ),
    );
  }

  function handleSelectHistory(item: HistoryQuestion) {
    setActiveQuestionIds([item.id]);
    setCategory(item.category);
    setMessages(historyItemToMessages(item));
  }

  function handleNewQuestion() {
    setActiveQuestionIds([]);
    setCategory(null);
    setMessages([]);
    setQuestion("");
    setFocusSignal((n) => n + 1);
  }

  function handleEditMessage(text: string) {
    setQuestion(text);
    setFocusSignal((n) => n + 1);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (checkingSession) {
    return null;
  }

  return (
    <DashboardShell
      historyItems={history}
      activeQuestionIds={activeQuestionIds}
      onSelectHistory={handleSelectHistory}
      onNewQuestion={handleNewQuestion}
      onToggleShareable={handleToggleShareable}
      userEmail={userEmail}
      onSignOut={handleSignOut}
    >
      <div className="stage" data-mode={messages.length > 0 ? "active" : "idle"}>
        <div className="hero-copy">
          <div className="wordmark">
            <Image src="/brand/logo-mark.png" alt="" width={32} height={32} priority />
            JunkAi
          </div>
          <p className="tagline">
            Ask once. Benefit from every attempt before you — good and bad.
          </p>
        </div>

        <TryAsking onSelect={handleEditMessage} />

        <ChatThread messages={messages} onEdit={handleEditMessage} />

        <Composer
          value={question}
          onChange={setQuestion}
          onSubmit={handleAsk}
          disabled={sending}
          category={category}
          onCategoryChange={setCategory}
          focusSignal={focusSignal}
        />
      </div>
    </DashboardShell>
  );
}
