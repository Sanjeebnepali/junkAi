import Link from "next/link";
import { Header } from "@/components/Header";

export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col items-center">
      <Header />
      <main className="flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-6 py-12 text-center">
        <h1 className="font-mono text-2xl font-semibold text-ink">Kwellix</h1>
        <p className="font-sans text-sm text-ink-faint">
          A shared AI answer bank for student coding help. Ask once, and
          benefit from every attempt that came before you — good and bad.
        </p>
        <p className="font-sans text-xs text-ink-faint">
          For debugging and understanding — not for submitting as your own work.
        </p>
        <div className="flex gap-3">
          <Link
            href="/login"
            className="rounded-md border border-ink bg-ink px-5 py-2 font-mono text-sm text-paper transition-colors hover:bg-paper hover:text-ink"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="rounded-md border border-ink px-5 py-2 font-mono text-sm text-ink transition-colors hover:bg-ink hover:text-paper"
          >
            Sign up
          </Link>
        </div>
      </main>
    </div>
  );
}
