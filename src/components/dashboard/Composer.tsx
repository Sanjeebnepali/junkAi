"use client";

import { useEffect, useRef, type KeyboardEvent, type SubmitEvent } from "react";
import { SendIcon } from "./icons";

const CATEGORIES: { value: string; label: string }[] = [
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "data structures", label: "Data Structures" },
  { value: "web dev", label: "Web Dev" },
  { value: "java", label: "Java" },
];

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  category: string | null;
  onCategoryChange: (category: string | null) => void;
  focusSignal: number;
}

export function Composer({
  value,
  onChange,
  onSubmit,
  disabled,
  category,
  onCategoryChange,
  focusSignal,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  useEffect(() => {
    if (focusSignal === 0) return;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [focusSignal]);

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (value.trim().length > 0) onSubmit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (value.trim().length > 0) onSubmit();
    }
  }

  const placeholder = category ? `Ask a ${category} question...` : "Ask a coding question...";

  return (
    <div className="composer-dock">
      <form className="composer" onSubmit={handleSubmit}>
        <div className="input-shell">
          <textarea
            ref={textareaRef}
            className="question-field"
            rows={1}
            placeholder={placeholder}
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
          />
          <div className="input-toolbar">
            <span className="toolbar-spacer" />
            <button
              className="send-btn"
              type="submit"
              disabled={disabled || value.trim().length === 0}
              aria-label="Ask"
            >
              <SendIcon />
            </button>
          </div>
        </div>

        <div className="chip-row">
          {CATEGORIES.map((option) => (
            <button
              key={option.value}
              type="button"
              className="chip"
              aria-pressed={category === option.value}
              onClick={() =>
                onCategoryChange(category === option.value ? null : option.value)
              }
            >
              {option.label}
            </button>
          ))}
        </div>

        <p className="composer-note">
          For debugging and understanding — not for submitting as your own work.
        </p>
      </form>
    </div>
  );
}
