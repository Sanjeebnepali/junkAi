"use client";

import { useEffect, useRef, type SubmitEvent } from "react";

interface QuestionInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
}

export function QuestionInput({
  value,
  onChange,
  onSubmit,
  disabled,
}: QuestionInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (value.trim().length > 0) {
      onSubmit();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-col gap-3">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Ask a coding question..."
        rows={1}
        disabled={disabled}
        className="w-full resize-none overflow-hidden rounded-none border border-border bg-paper px-4 py-3 font-mono text-sm text-ink placeholder:text-ink-muted disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={disabled || value.trim().length === 0}
        className="self-center rounded-none border border-ink bg-ink px-6 py-2 font-mono text-sm text-paper transition-colors hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
      >
        {disabled ? "Asking..." : "Ask"}
      </button>
    </form>
  );
}
