"use client";

import { useEffect, useRef, useState } from "react";
import { FeedbackButtons } from "@/components/FeedbackButtons";
import { BucketControl, type BucketOption } from "./BucketControl";
import { CheckIcon, CopyIcon, EditIcon } from "./icons";
import type { ChatMessage } from "./chat-types";
import type { AnswerSourceProvider } from "@/lib/types";

function formatSourceProviderLabel(
  sourceProvider: AnswerSourceProvider,
  matchCount?: number,
): string {
  if (sourceProvider === "internal_synthesis") {
    return typeof matchCount === "number"
      ? `Synthesized from ${matchCount} prior answer${matchCount === 1 ? "" : "s"}`
      : "Synthesized from prior answers";
  }
  return "Freshly generated";
}

function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).catch(() => copyViaExecCommand(text));
  }
  return copyViaExecCommand(text);
}

// Sandboxed/older browser contexts can block the async Clipboard API - this
// falls back to plain selection + execCommand, which only needs a user
// gesture rather than a granted permission.
function copyViaExecCommand(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-1000px";
    document.body.appendChild(textarea);
    textarea.select();
    const succeeded = document.execCommand("copy");
    document.body.removeChild(textarea);
    if (succeeded) {
      resolve();
    } else {
      reject(new Error("execCommand copy failed"));
    }
  });
}

interface ChatThreadProps {
  messages: ChatMessage[];
  onEdit: (text: string) => void;
  /** Every bucket seen so far in this conversation - passed through to each turn's BucketControl. */
  conversationBuckets: BucketOption[];
  onBucketChange: (questionId: string, targetBucketId: string | null) => Promise<void>;
}

export function ChatThread({
  messages,
  onEdit,
  conversationBuckets,
  onBucketChange,
}: ChatThreadProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const lastUserIndex = messages.reduce(
    (acc, message, index) => (message.role === "user" ? index : acc),
    -1,
  );

  return (
    <div className="thread" ref={scrollRef}>
      {messages.map((message, index) => (
        <ChatBubble
          key={message.id}
          message={message}
          isLastUser={index === lastUserIndex}
          onEdit={onEdit}
          conversationBuckets={conversationBuckets}
          onBucketChange={onBucketChange}
        />
      ))}
    </div>
  );
}

interface ChatBubbleProps {
  message: ChatMessage;
  isLastUser: boolean;
  onEdit: (text: string) => void;
  conversationBuckets: BucketOption[];
  onBucketChange: (questionId: string, targetBucketId: string | null) => Promise<void>;
}

function ChatBubble({
  message,
  isLastUser,
  onEdit,
  conversationBuckets,
  onBucketChange,
}: ChatBubbleProps) {
  const [copied, setCopied] = useState(false);
  // Local consts, not repeated message.* property access - narrows fully
  // inside the onChange closure below, which a property access wouldn't.
  const { questionId, bucketId, bucketLabel } = message;

  function handleCopy() {
    copyToClipboard(message.text)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1000);
      })
      .catch(() => {
        /* both copy mechanisms unavailable in this context */
      });
  }

  return (
    <div className={`bubble-row bubble-row--${message.role}`}>
      {message.role === "assistant" && <div className="bubble-sender">JunkAi</div>}
      <div className="bubble-wrap">
        <div className={`bubble bubble--${message.role}`}>
          {message.pending ? <TypingDots /> : message.text}
        </div>

        {message.role === "assistant" && !message.pending && message.sourceProvider && (
          <span className="text-xs text-ink-faint">
            {formatSourceProviderLabel(message.sourceProvider, message.matchCount)}
          </span>
        )}

        {message.role === "user" && (
          <div className="bubble-actions">
            <button
              type="button"
              className="bubble-action"
              aria-label="Copy message"
              onClick={handleCopy}
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
            </button>
            {isLastUser && (
              <button
                type="button"
                className="bubble-action"
                aria-label="Edit message"
                onClick={() => onEdit(message.text)}
              >
                <EditIcon />
              </button>
            )}
          </div>
        )}

        {message.role === "assistant" &&
          questionId &&
          message.answerId &&
          !message.pending && (
            <div className="flex flex-col gap-2">
              <FeedbackButtons
                questionId={questionId}
                answerId={message.answerId}
              />
              {bucketId && bucketLabel && (
                <BucketControl
                  bucketId={bucketId}
                  bucketLabel={bucketLabel}
                  conversationBuckets={conversationBuckets}
                  onChange={(targetBucketId) => onBucketChange(questionId, targetBucketId)}
                />
              )}
            </div>
          )}
      </div>
    </div>
  );
}

function TypingDots() {
  return (
    <div className="typing-dots">
      <span />
      <span />
      <span />
    </div>
  );
}
