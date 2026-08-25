-- Migration: Enforce 1 vote per user per answer to prevent score manipulation / self-voting.

CREATE TABLE IF NOT EXISTS answer_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  answer_id UUID NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
  vote_kind TEXT NOT NULL CHECK (vote_kind IN ('upvote', 'downvote')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, answer_id)
);

ALTER TABLE answer_votes ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS answer_votes_user_answer_idx ON answer_votes(user_id, answer_id);

COMMENT ON TABLE answer_votes IS
  'Records 1 vote per user per answer to prevent vote manipulation and self-vote gaming.';
