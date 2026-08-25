import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";

export interface ConfidenceAuditRecord {
  answerId: string;
  previousScore: number;
  newScore: number;
  delta: number;
  reason: "repeat_question_penalty" | "repeat_question_bonus" | "manual_vote" | "silent_success" | "cross_user_failure";
  triggeredBy?: string;
}

/**
 * Inserts an immutable audit log record for a confidence_score change.
 */
export async function logConfidenceChange(record: ConfidenceAuditRecord): Promise<void> {
  try {
    const { error } = await supabaseAdmin.from("confidence_audit_logs").insert({
      answer_id: record.answerId,
      previous_score: record.previousScore,
      new_score: record.newScore,
      delta: record.delta,
      reason: record.reason,
      triggered_by: record.triggeredBy ?? null,
    });

    if (error) {
      console.error("[confidence-audit] Failed to write confidence audit log", error);
    }
  } catch (error) {
    console.error("[confidence-audit] Error logging confidence change", error);
  }
}
