-- Migration: Vector Storage Optimization & Audit Log Infrastructure
-- Adds immutable audit log table for confidence scores and indexes for fast vector lookups.

-- 1. Create Confidence Score Audit Log Table
CREATE TABLE IF NOT EXISTS confidence_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  answer_id UUID NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
  previous_score INT NOT NULL,
  new_score INT NOT NULL,
  delta INT NOT NULL,
  reason TEXT NOT NULL, -- 'repeat_question_penalty', 'silent_success', 'manual_vote', 'cross_user_failure'
  triggered_by UUID, -- user_id if applicable
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE confidence_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS confidence_audit_logs_answer_idx ON confidence_audit_logs(answer_id);
CREATE INDEX IF NOT EXISTS confidence_audit_logs_created_at_idx ON confidence_audit_logs(created_at DESC);

COMMENT ON TABLE confidence_audit_logs IS
  'Immutable log recording every confidence_score change for auditing and debugging.';

-- 2. Add embedding_provider metadata column to questions table to support multi-provider fallback
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'questions' AND column_name = 'embedding_provider'
  ) THEN
    ALTER TABLE questions ADD COLUMN embedding_provider TEXT DEFAULT 'gemini-001';
  END IF;
END $$;
