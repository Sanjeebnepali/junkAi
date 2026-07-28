export type AnswerDisplayStatus = "empty" | "loading" | "populated";

interface AnswerDisplayProps {
  status: AnswerDisplayStatus;
  answer?: string;
}

export function AnswerDisplay({ status, answer }: AnswerDisplayProps) {
  return (
    <div
      aria-live="polite"
      className="min-h-32 w-full rounded-none border border-border bg-paper-muted px-4 py-3 font-mono text-sm text-ink"
    >
      {status === "empty" && (
        <span className="text-ink-muted">Your answer will appear here.</span>
      )}
      {status === "loading" && (
        <span className="text-ink-muted">Searching the answer bank...</span>
      )}
      {status === "populated" && answer}
    </div>
  );
}
