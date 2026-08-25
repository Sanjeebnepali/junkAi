import Link from "next/link";

export const metadata = {
  title: "Privacy Policy & Data Sharing Consent — Kwellix",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] p-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-8 glass-panel p-8 rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
          <h1 className="text-3xl font-bold brand-text">Privacy Policy & Peer Data Consent</h1>
          <Link
            href="/dashboard"
            className="text-xs font-mono text-[var(--text-secondary)] hover:text-white transition"
          >
            ← Back to App
          </Link>
        </div>

        <section className="space-y-4 text-sm text-[var(--text-secondary)] leading-relaxed">
          <h2 className="text-lg font-semibold text-white">1. How Kwellix Recycles AI Context</h2>
          <p>
            Kwellix operates a shared peer memory bank. When you interact with AI models through our dashboard or browser extension, questions and AI responses are processed to provide instant answers to other users asking similar topics.
          </p>

          <h2 className="text-lg font-semibold text-white">2. Data Anonymization & Security</h2>
          <p>
            All identifying information (names, emails, user IDs) is stripped before context is made available for cross-user synthesis. Personal questions marked as non-shareable (`is_shareable: false`) are excluded from global searches.
          </p>

          <h2 className="text-lg font-semibold text-white">3. Your Rights Under GDPR & CCPA</h2>
          <p>
            You have the right to request a complete copy of your personal data or request permanent deletion of your account and all linked questions via our automated endpoints:
          </p>
          <ul className="list-disc list-inside font-mono text-xs text-indigo-300 space-y-1">
            <li>Data Export: GET /api/user/export</li>
            <li>Account Erasure: Permanent scrub via hard_delete_user_account</li>
          </ul>

          <h2 className="text-lg font-semibold text-white">4. Academic Integrity Guidelines</h2>
          <p>
            Kwellix is designed explicitly as a conceptual debugging and learning companion. It is strictly prohibited to use Kwellix to bypass academic policies.
          </p>
        </section>
      </div>
    </div>
  );
}
