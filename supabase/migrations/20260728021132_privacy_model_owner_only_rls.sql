-- Privacy model: raw question/answer text is never readable cross-user via
-- the anon/authenticated client. Only the owning user can read/write their
-- own rows. Cross-user matching + synthesis happens exclusively server-side
-- via the service_role key (which bypasses RLS by design and must never be
-- exposed to the browser). is_shareable/deleted_at are enforced inside the
-- server-side matching query (match_questions below), not via a
-- client-readable policy.

alter table questions enable row level security;
alter table answers enable row level security;

-- ---------- questions: new privacy columns ----------

alter table questions
  add column if not exists is_shareable boolean not null default true,
  add column if not exists deleted_at timestamptz;

-- ---------- answers: status becomes a real enum ----------

do $$
begin
  if not exists (select 1 from pg_type where typname = 'answer_status') then
    create type answer_status as enum ('accepted', 'rejected', 'superseded');
  end if;
end $$;

alter table answers drop constraint if exists answers_status_check;

alter table answers
  alter column status drop default,
  alter column status type answer_status using status::answer_status,
  alter column status set default 'accepted'::answer_status;

-- ---------- drop the old cross-user-readable policies ----------

drop policy if exists "Questions are readable by authenticated users" on questions;
drop policy if exists "Users can insert their own questions" on questions;
drop policy if exists "Answers are readable by authenticated users" on answers;
drop policy if exists "Authenticated users can insert answers" on answers;

-- ---------- questions: owner-only. No DELETE policy - deleted_at is the
-- sanctioned removal path, so a hard DELETE is intentionally not exposed
-- to the client. ----------

create policy "Users can view their own questions"
  on questions for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own questions"
  on questions for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own questions"
  on questions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------- answers: ownership is derived from the parent question, since
-- answers has no user_id of its own. No DELETE policy anywhere - rejected
-- answers must never be deleted, only marked, since a different user may
-- still find them useful later. ----------

create policy "Users can view answers to their own questions"
  on answers for select
  to authenticated
  using (
    exists (
      select 1 from questions
      where questions.id = answers.question_id
        and questions.user_id = auth.uid()
    )
  );

create policy "Users can insert answers to their own questions"
  on answers for insert
  to authenticated
  with check (
    exists (
      select 1 from questions
      where questions.id = answers.question_id
        and questions.user_id = auth.uid()
    )
  );

create policy "Users can update answers to their own questions"
  on answers for update
  to authenticated
  using (
    exists (
      select 1 from questions
      where questions.id = answers.question_id
        and questions.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from questions
      where questions.id = answers.question_id
        and questions.user_id = auth.uid()
    )
  );

-- ---------- server-side cross-user matching now filters on the privacy
-- columns directly, so every caller gets this enforcement for free
-- regardless of which API route invokes it. Left as an invoker-rights
-- (non SECURITY DEFINER) function on purpose: if it's ever called with a
-- normal user JWT instead of the service role, RLS still applies and the
-- caller only sees their own rows - never a leak, just a smaller result. ----------

create or replace function match_questions(query_embedding vector(768), match_count int default 5)
returns table (
  id uuid,
  text text,
  category text,
  similarity float
)
language sql stable
set search_path = public, extensions
as $$
  select
    questions.id,
    questions.text,
    questions.category,
    1 - (questions.embedding <=> query_embedding) as similarity
  from questions
  where questions.embedding is not null
    and questions.is_shareable = true
    and questions.deleted_at is null
  order by questions.embedding <=> query_embedding
  limit match_count;
$$;
