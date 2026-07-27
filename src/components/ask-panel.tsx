"use client";

import { useState, type FormEvent } from "react";

export function AskPanel() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setAnswer("Answer generation isn't wired up yet — this is just the UI shell.");
  }

  return (
    <section className="flex w-full max-w-2xl flex-col gap-4">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label
          htmlFor="question"
          className="text-sm font-medium text-zinc-700 dark:text-zinc-300"
        >
          Ask a coding question
        </label>
        <textarea
          id="question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="e.g. Why does my Python for-loop skip the last item?"
          rows={4}
          className="rounded-lg border border-zinc-300 bg-white p-3 text-sm text-zinc-900 focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <button
          type="submit"
          disabled={question.trim().length === 0}
          className="self-start rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
        >
          Ask
        </button>
      </form>

      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
        {answer ?? "Your answer will appear here."}
      </div>
    </section>
  );
}
