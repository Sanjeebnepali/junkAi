"use client";

import { useState } from "react";
import type { HistoryQuestion } from "@/lib/types";
import { CheckIcon, EyeIcon, EyeOffIcon, TrashIcon } from "./icons";

interface HistoryItemProps {
  item: HistoryQuestion;
  isActive: boolean;
  onSelect: () => void;
  onToggleShareable: (questionId: string, nextIsShareable: boolean) => Promise<void>;
  onDelete: (questionId: string) => Promise<void>;
}

type ToggleState = "idle" | "pending" | "success" | "error";
const FLASH_DURATION_MS = 1200;

// Toggling takes effect immediately (cancel-after, not confirm-before) - the
// honest note about what it does and doesn't undo lives in the title
// tooltip, right on the control itself.
const EXCLUDE_NOTE =
  "Exclude from shared bank — stops it being used for future matches, but can't undo answers other students already got from it";
const INCLUDE_NOTE = "Include in the shared bank again";

export function HistoryItem({
  item,
  isActive,
  onSelect,
  onToggleShareable,
  onDelete,
}: HistoryItemProps) {
  const [toggleState, setToggleState] = useState<ToggleState>("idle");
  const [deleting, setDeleting] = useState(false);

  async function handleToggle() {
    setToggleState("pending");
    try {
      await onToggleShareable(item.id, !item.isShareable);
      setToggleState("success");
      window.setTimeout(() => setToggleState("idle"), FLASH_DURATION_MS);
    } catch {
      setToggleState("error");
      window.setTimeout(() => setToggleState("idle"), FLASH_DURATION_MS);
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete this question? This removes it from your history and can't be undone.")) {
      return;
    }
    setDeleting(true);
    try {
      await onDelete(item.id);
    } catch {
      setDeleting(false);
    }
  }

  const note = item.isShareable ? EXCLUDE_NOTE : INCLUDE_NOTE;

  return (
    <div className="history-item" data-active={isActive ? "true" : undefined}>
      <button type="button" className="history-item-open" onClick={onSelect}>
        <span className="q">{item.text}</span>
        <span className="meta">
          <span className="tag">{item.category ?? "uncategorized"}</span>
          {item.answers.length > 1 && (
            <span className="count-badge">{item.answers.length} answers</span>
          )}
          {!item.isShareable && <span className="excluded-badge">Excluded</span>}
        </span>
      </button>
      <button
        type="button"
        className="history-item-shareable"
        aria-pressed={!item.isShareable}
        aria-label={note}
        title={toggleState === "error" ? "Couldn't update - try again" : note}
        disabled={toggleState === "pending"}
        onClick={handleToggle}
      >
        {toggleState === "success" ? (
          <CheckIcon size={12} />
        ) : item.isShareable ? (
          <EyeIcon size={12} />
        ) : (
          <EyeOffIcon size={12} />
        )}
      </button>
      <button
        type="button"
        className="history-item-delete"
        aria-label="Delete this question"
        title="Delete this question"
        disabled={deleting}
        onClick={handleDelete}
      >
        <TrashIcon size={12} />
      </button>
    </div>
  );
}
