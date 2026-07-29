-- Real /api/feedback (upvote/downvote/correction), automatic repeat-
-- question detection, and the linking mechanism they share. Nothing here
-- ever deletes a row - rejected/superseded answers stay in the table
-- because a different question may still find them useful later.

-- ---------- answers: new columns ----------

alter table answers
  add column if not exists possibly_unsatisfying boolean not null default false,
  add column if not exists confidence numeric not null default 1 check (confidence >= 0 and confidence <= 1),
  add column if not exists supersedes_answer_id uuid references answers(id);

comment on column answers.possibly_unsatisfying is
  'Set automatically when the same user re-asks a highly similar question shortly after - an implicit signal the earlier answer likely did not help, even though nobody clicked down vote.';
comment on column answers.confidence is
  'Trust score in [0,1], starts at 1 and is lowered by automatic repeat-question detection. Purely informational - does not gate matching/synthesis, which already considers every answer regardless of status.';
comment on column answers.supersedes_answer_id is
  'Points at the answer this one replaces, for both explicit corrections and automatic repeat-question detection. The old row is marked status=superseded but never deleted.';

-- ---------- vote / correction writes, atomic + RLS-scoped ----------
-- security invoker so these run with the calling user's own JWT - RLS on
-- answers ("own questions only") applies exactly as it would to a plain
-- update/insert from the client, no privilege escalation.

create or replace function apply_answer_vote(target_answer_id uuid, vote_kind text)
returns setof answers
language sql
security invoker
set search_path = public
as $$
  update answers
  set
    upvotes = case when vote_kind = 'upvote' then upvotes + 1 else upvotes end,
    downvotes = case when vote_kind = 'downvote' then downvotes + 1 else downvotes end,
    status = case
      when vote_kind = 'upvote' then 'accepted'::answer_status
      when vote_kind = 'downvote' then 'rejected'::answer_status
      else status
    end
  where id = target_answer_id
    and vote_kind in ('upvote', 'downvote')
  returning *;
$$;

create or replace function apply_answer_correction(
  target_question_id uuid,
  target_old_answer_id uuid,
  correction_text text
)
returns setof answers
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_answer answers;
begin
  update answers
  set status = 'superseded'
  where id = target_old_answer_id
    and question_id = target_question_id;

  if not found then
    raise exception 'old_answer_not_found_or_not_owned';
  end if;

  insert into answers (question_id, text, is_synthesized, status, supersedes_answer_id)
  values (target_question_id, correction_text, false, 'accepted', target_old_answer_id)
  returning * into new_answer;

  return next new_answer;
end;
$$;

-- ---------- repeat-question detection ----------
-- Scoped to the caller's own recent questions. Deliberately does NOT
-- filter on is_shareable (that column governs cross-user matching, not
-- "can I see my own question") and is invoker-rights so RLS's "Users can
-- view their own questions" policy does the actual scoping - this must
-- only ever be called with a normal user JWT, never the service role.

create or replace function match_own_recent_questions(query_embedding vector(768), match_count int default 5)
returns table (
  id uuid,
  text text,
  category text,
  similarity float
)
language sql stable
security invoker
set search_path = public, extensions
as $$
  select
    questions.id,
    questions.text,
    questions.category,
    1 - (questions.embedding <=> query_embedding) as similarity
  from questions
  where questions.embedding is not null
    and questions.deleted_at is null
    and questions.created_at >= now() - interval '15 minutes'
  order by questions.embedding <=> query_embedding
  limit match_count;
$$;
