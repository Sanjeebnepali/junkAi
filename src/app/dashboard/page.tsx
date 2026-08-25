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
import type { BucketOption } from "@/components/dashboard/BucketControl";
import type {
  AskResponse,
  BucketRequestBody,
  BucketResponse,
  DeleteQuestionResponse,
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
      conversationId: item.conversationId ?? undefined,
      bucketId: item.bucketId ?? undefined,
      bucketLabel: item.bucketLabel ?? undefined,
    })),
  ];
}

// Every bucket seen so far in the currently loaded thread, deduped by id -
// what BucketControl's dropdown offers as "other buckets in this chat".
function collectConversationBuckets(messages: ChatMessage[]): BucketOption[] {
  const buckets: BucketOption[] = [];
  const seenIds = new Set<string>();
  for (const message of messages) {
    if (message.bucketId && message.bucketLabel && !seenIds.has(message.bucketId)) {
      seenIds.add(message.bucketId);
      buckets.push({ id: message.bucketId, label: message.bucketLabel });
    }
  }
  return buckets;
}

export default function DashboardPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryQuestion[]>([]);
  const [activeQuestionIds, setActiveQuestionIds] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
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

      try {
        const response = await fetch("/api/questions", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (response.ok) {
          const result = (await response.json()) as QuestionsResponse;
          setHistory(result.questions);
        }
      } finally {
        setIsHistoryLoading(false);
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
        body: JSON.stringify({
          question: askedText,
          category: category ?? undefined,
          conversationId: conversationId ?? undefined,
        }),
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
      conversationId: result.conversationId,
      bucketId: result.bucketId,
      bucketLabel: result.bucketLabel,
      bankEvidence: result.bankEvidence,
    });
    setActiveQuestionIds((prev) => [...prev, result.questionId]);
    setConversationId(result.conversationId);
    setSending(false);

    const createdAt = new Date().toISOString();
    setHistory((prev) => [
      {
        id: result.questionId,
        text: askedText,
        category,
        createdAt,
        isShareable: true,
        conversationId: result.conversationId,
        bucketId: result.bucketId,
        bucketLabel: result.bucketLabel,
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

  async function handleBucketChange(questionId: string, targetBucketId: string | null) {
    const token = await getClientAccessToken();
    if (!token) {
      router.replace("/login");
      throw new Error("not_authenticated");
    }

    // Save previous state for potential rollback
    const prevMessages = messages;
    const prevHistory = history;

    // Determine optimistic label
    const conversationBuckets = collectConversationBuckets(messages);
    const matchedOptBucket = conversationBuckets.find((b) => b.id === targetBucketId);
    const targetQuestion = history.find((q) => q.id === questionId);
    const optimisticLabel =
      matchedOptBucket?.label ??
      (targetQuestion?.text
        ? targetQuestion.text.length > 60
          ? targetQuestion.text.slice(0, 57) + "…"
          : targetQuestion.text
        : "Standalone Topic");
    const optimisticBucketId = targetBucketId ?? `opt-${crypto.randomUUID()}`;

    // Optimistic UI updates
    setMessages((prev) =>
      prev.map((message) =>
        message.questionId === questionId
          ? { ...message, bucketId: optimisticBucketId, bucketLabel: optimisticLabel }
          : message,
      ),
    );
    setHistory((prev) =>
      prev.map((item) =>
        item.id === questionId
          ? { ...item, bucketId: optimisticBucketId, bucketLabel: optimisticLabel }
          : item,
      ),
    );

    try {
      const body: BucketRequestBody = { questionId, targetBucketId };
      const response = await fetch("/api/bucket", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        throw new Error("bucket_change_failed");
      }

      const result = (await response.json()) as BucketResponse;
      // Reconcile real server response IDs/labels
      setMessages((prev) =>
        prev.map((message) =>
          message.questionId === questionId
            ? { ...message, bucketId: result.bucketId, bucketLabel: result.bucketLabel }
            : message,
        ),
      );
      setHistory((prev) =>
        prev.map((item) =>
          item.id === questionId
            ? { ...item, bucketId: result.bucketId, bucketLabel: result.bucketLabel }
            : item,
        ),
      );
    } catch (error) {
      // Rollback on failure
      setMessages(prevMessages);
      setHistory(prevHistory);
      throw error;
    }
  }

  async function handleToggleShareable(questionId: string, nextIsShareable: boolean) {
    const token = await getClientAccessToken();
    if (!token) {
      router.replace("/login");
      throw new Error("not_authenticated");
    }

    const prevHistory = history;

    // Optimistic state update
    setHistory((prev) =>
      prev.map((item) =>
        item.id === questionId ? { ...item, isShareable: nextIsShareable } : item,
      ),
    );

    try {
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
    } catch (error) {
      // Rollback on failure
      setHistory(prevHistory);
      throw error;
    }
  }

  async function handleDeleteQuestion(questionId: string) {
    const token = await getClientAccessToken();
    if (!token) {
      router.replace("/login");
      throw new Error("not_authenticated");
    }

    const prevHistory = history;

    // Optimistic deletion from sidebar list
    setHistory((prev) => prev.filter((item) => item.id !== questionId));

    try {
      const response = await fetch(`/api/questions/${questionId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        throw new Error("delete_question_failed");
      }

      if (activeQuestionIds.includes(questionId)) {
        handleNewQuestion();
      }
    } catch (error) {
      // Rollback on failure
      setHistory(prevHistory);
      throw error;
    }
  }

  async function handleClearHistory() {
    const token = await getClientAccessToken();
    if (!token) {
      router.replace("/login");
      throw new Error("not_authenticated");
    }

    const response = await fetch("/api/questions", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      throw new Error("clear_history_failed");
    }

    setHistory([]);
    handleNewQuestion();
  }

  // A conversationId means this question's session is persisted - reload
  // every question in it (not just the one clicked) so the bucket dropdown
  // has real sibling buckets to offer, same as a live multi-question
  // session would. Pre-migration items have no conversationId, so they
  // fall back to loading just the single question, as before.
  async function handleSelectHistory(item: HistoryQuestion) {
    setCategory(item.category);

    if (item.conversationId) {
      const token = await getClientAccessToken();
      if (token) {
        const response = await fetch(`/api/conversations/${item.conversationId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const result = (await response.json()) as QuestionsResponse;
          setConversationId(item.conversationId);
          setActiveQuestionIds(result.questions.map((question) => question.id));
          setMessages(result.questions.flatMap(historyItemToMessages));
          return;
        }
      }
    }

    setConversationId(null);
    setActiveQuestionIds([item.id]);
    setMessages(historyItemToMessages(item));
  }

  function handleNewQuestion() {
    setActiveQuestionIds([]);
    setCategory(null);
    setMessages([]);
    setConversationId(null);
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
      isHistoryLoading={isHistoryLoading}
      onSelectHistory={handleSelectHistory}
      onNewQuestion={handleNewQuestion}
      onToggleShareable={handleToggleShareable}
      onDeleteQuestion={handleDeleteQuestion}
      onClearHistory={handleClearHistory}
      userEmail={userEmail}
      onSignOut={handleSignOut}
    >
      <div className="stage" data-mode={messages.length > 0 ? "active" : "idle"}>
        <div className="hero-copy">
          <div className="wordmark">
            <Image src="/brand/logo-mark.png" alt="" width={32} height={32} priority />
            Kwellix
          </div>
          <p className="tagline">
            Ask once. Benefit from every attempt before you — good and bad.
          </p>
        </div>

        <TryAsking onSelect={handleEditMessage} />

        <ChatThread
          messages={messages}
          onEdit={handleEditMessage}
          conversationBuckets={collectConversationBuckets(messages)}
          onBucketChange={handleBucketChange}
        />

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
