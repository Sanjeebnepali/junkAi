-- Passive demand-tracking for questions outside JunkAi's current coding
-- scope. The extension's category classifier (see
-- extension/category-classifier.js) only recognizes the 5 coding
-- categories the bank actually covers - everything else is logged here
-- instead of matched/synthesized, so what to build next is driven by real
-- usage data instead of guessing.

create table off_topic_questions (
  id uuid primary key default gen_random_uuid(),
  question_text text not null,
  detected_category text,
  user_id uuid references auth.users(id),
  created_at timestamptz not null default now(),
  was_answered boolean not null default false
);

alter table off_topic_questions enable row level security;

create index off_topic_questions_created_at_idx on off_topic_questions (created_at);

comment on table off_topic_questions is
  'One row per question the extension''s classifier did not recognize as one of JunkAi''s coding categories. Demand-tracking only - never fed into matching/synthesis. Never read back through the app; analysis happens directly against the table, same posture as answer_matches.';
comment on column off_topic_questions.detected_category is
  'Reserved for a future finer-grained (non-coding) classifier. The current classifier is a binary coding/off-topic check, so this is always null for now.';
comment on column off_topic_questions.was_answered is
  'Reserved for a future fallback-answer flow for off-topic categories. Unused by the current passthrough-only behavior.';

-- Insert-only from the client: a student's own off-topic question is logged
-- under their own id, but nothing reads it back through the app - same
-- posture as answer_matches in the confidence-score migration (RLS on,
-- zero select policies, admin/service-role reads directly).
create policy "Users can log their own off-topic questions"
  on off_topic_questions for insert
  to authenticated
  with check (auth.uid() = user_id);
