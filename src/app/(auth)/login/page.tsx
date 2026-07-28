"use client";

import { useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }

    router.push("/dashboard");
  }

  return (
    <main className="flex min-h-full flex-1 flex-col items-center justify-center px-6 py-12">
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-none border border-border p-6"
      >
        <h1 className="font-mono text-sm text-ink">Log in</h1>
        <label className="flex flex-col gap-1 font-mono text-xs text-ink-muted">
          Email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="rounded-none border border-border bg-paper px-3 py-2 font-mono text-sm text-ink"
          />
        </label>
        <label className="flex flex-col gap-1 font-mono text-xs text-ink-muted">
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            className="rounded-none border border-border bg-paper px-3 py-2 font-mono text-sm text-ink"
          />
        </label>
        {error && <p className="font-mono text-xs text-ink">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="rounded-none border border-ink bg-ink px-4 py-2 font-mono text-sm text-paper disabled:opacity-50"
        >
          {loading ? "Logging in..." : "Log in"}
        </button>
        <p className="font-sans text-xs text-ink-muted">
          No account?{" "}
          <Link href="/signup" className="text-ink underline">
            Sign up
          </Link>
        </p>
      </form>
    </main>
  );
}
