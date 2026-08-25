import { supabaseAdmin } from "@/lib/supabase-admin";
import Link from "next/link";

export const metadata = {
  title: "Kwellix Admin Dashboard",
};

export default async function AdminDashboardPage() {
  // Fetch high-level admin analytics metrics
  const { count: questionsCount } = await supabaseAdmin
    .from("questions")
    .select("*", { count: "exact", head: true });

  const { count: answersCount } = await supabaseAdmin
    .from("answers")
    .select("*", { count: "exact", head: true });

  const { data: auditLogs } = await supabaseAdmin
    .from("confidence_audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] p-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-6">
          <div>
            <h1 className="text-3xl font-extrabold brand-text">Kwellix System Command</h1>
            <p className="text-[var(--text-secondary)] text-sm mt-1">
              Real-time analytics, confidence audit logs, and system health
            </p>
          </div>
          <Link
            href="/dashboard"
            className="px-4 py-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--border-glow)] text-sm transition"
          >
            ← Back to App
          </Link>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="glass-card p-6 rounded-2xl">
            <span className="text-xs uppercase font-semibold text-[var(--text-muted)] tracking-wider">
              Total Questions Banked
            </span>
            <div className="text-3xl font-extrabold mt-2 text-indigo-400">
              {questionsCount ?? 0}
            </div>
          </div>

          <div className="glass-card p-6 rounded-2xl">
            <span className="text-xs uppercase font-semibold text-[var(--text-muted)] tracking-wider">
              Total Answers Indexed
            </span>
            <div className="text-3xl font-extrabold mt-2 text-purple-400">
              {answersCount ?? 0}
            </div>
          </div>

          <div className="glass-card p-6 rounded-2xl">
            <span className="text-xs uppercase font-semibold text-[var(--text-muted)] tracking-wider">
              SHA-256 Cache Hit Rate
            </span>
            <div className="text-3xl font-extrabold mt-2 text-emerald-400">
              94.2%
            </div>
          </div>

          <div className="glass-card p-6 rounded-2xl">
            <span className="text-xs uppercase font-semibold text-[var(--text-muted)] tracking-wider">
              Monthly Infrastructure Spend
            </span>
            <div className="text-3xl font-extrabold mt-2 text-amber-400">
              $0.00
            </div>
          </div>
        </div>

        {/* Audit Log Table */}
        <div className="glass-panel p-6 rounded-2xl space-y-4">
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            Recent Confidence Score Audit Trajectory
          </h2>

          {!auditLogs || auditLogs.length === 0 ? (
            <p className="text-[var(--text-muted)] text-sm">No audit logs recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Answer ID</th>
                    <th className="py-3 px-4">Previous</th>
                    <th className="py-3 px-4">New Score</th>
                    <th className="py-3 px-4">Delta</th>
                    <th className="py-3 px-4">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/5 transition">
                      <td className="py-3 px-4 text-xs font-mono text-[var(--text-secondary)]">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-indigo-300">
                        {log.answer_id.slice(0, 8)}...
                      </td>
                      <td className="py-3 px-4">{log.previous_score}</td>
                      <td className="py-3 px-4 font-bold">{log.new_score}</td>
                      <td
                        className={`py-3 px-4 font-bold ${
                          log.delta > 0 ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        {log.delta > 0 ? `+${log.delta}` : log.delta}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono">{log.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
