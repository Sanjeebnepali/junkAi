-- Migration: GDPR Hard Delete RPC function
-- Permanently deletes all user questions, answers, and data upon request.

CREATE OR REPLACE FUNCTION hard_delete_user_account(target_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Delete answer matches provenance records
  DELETE FROM answer_matches WHERE matched_user_id = target_user_id;

  -- Delete answers linked to user's questions
  DELETE FROM answers WHERE question_id IN (
    SELECT id FROM questions WHERE user_id = target_user_id
  );

  -- Delete user's questions
  DELETE FROM questions WHERE user_id = target_user_id;

  -- Delete user's conversations
  DELETE FROM conversations WHERE user_id = target_user_id;
END;
$$;

COMMENT ON FUNCTION hard_delete_user_account IS
  'GDPR-compliant hard delete function scrubbing all user questions, answers, and conversation history.';
