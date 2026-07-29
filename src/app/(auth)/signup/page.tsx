"use client";

import { useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const { error: signUpError } = await supabase.auth.signUp({
      email,
      password,
    });

    setLoading(false);

    if (signUpError) {
      setError(signUpError.message);
      return;
    }

    router.push("/dashboard");
  }

  return (
    <main className="flex min-h-full flex-1 flex-col items-center justify-center px-6 py-12">
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-lg border border-border bg-paper-muted p-6"
      >
        <h1 className="font-mono text-sm font-semibold text-ink">Sign up</h1>
        <label className="flex flex-col gap-1 font-mono text-xs text-ink-faint">
          Email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="rounded-md border border-border bg-paper px-3 py-2 font-mono text-sm text-ink"
          />
        </label>
        <label className="flex flex-col gap-1 font-mono text-xs text-ink-faint">
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={6}
            className="rounded-md border border-border bg-paper px-3 py-2 font-mono text-sm text-ink"
          />
        </label>
        {error && <p className="font-mono text-xs text-ink">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="rounded-md border border-ink bg-ink px-4 py-2 font-mono text-sm text-paper transition-colors hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Signing up..." : "Sign up"}
        </button>
        <p className="font-sans text-xs text-ink-faint">
          Already have an account?{" "}
          <Link href="/login" className="text-ink underline">
            Log in
          </Link>
        </p>
      </form>
    </main>
  );
}
