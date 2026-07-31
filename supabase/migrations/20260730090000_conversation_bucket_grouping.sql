-- Manual topic-bucket grouping. A conversation is a persisted session of
-- questions; within it, each question auto-joins or creates a "bucket" -
-- an embedding-similarity topic cluster - which the student can override
-- (move to a sibling bucket, or unlink into its own standalone one).
-- Deliberately independent of the confidence-score system - buckets are a
-- student-facing organizational layer only, not a scoring signal.

-- ---------- tables ----------

create table conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

alter table conversations enable row level security;

comment on table conversations is
  'One row per chat session. Created lazily by /api/ask on the first question of a session; immutable afterward.';

create table buckets (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  -- Denormalized from conversations.user_id so RLS here doesn't need a join
  -- - same reasoning as every other owner-scoped policy in this project.
  user_id uuid not null references auth.users(id),
  label text not null,
  representative_question_id uuid references questions(id),
  created_at timestamptz not null default now()
);

alter table buckets enable row level security;

comment on table buckets is
  'One row per topic cluster within a conversation. label and representative_question_id always track the earliest remaining member - see move_question_to_bucket.';

alter table questions
  add column conversation_id uuid references conversations(id),
  add column bucket_id uuid references buckets(id);

comment on column questions.conversation_id is
  'Which chat session this question belongs to. Null for rows asked before this feature existed - never backfilled.';
comment on column questions.bucket_id is
  'Which topic cluster within its conversation this question belongs to. Null for rows asked before this feature existed.';

-- ---------- RLS: owner-only, same style as questions/answers ----------

create policy "Users can view their own conversations"
  on conversations for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own conversations"
  on conversations for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can view their own buckets"
  on buckets for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own buckets"
  on buckets for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own buckets"
  on buckets for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Unlike questions/answers, an empty bucket has no standalone value once
-- its last member moves elsewhere - hard-delete (not soft) is the correct
-- cleanup, see move_question_to_bucket.
create policy "Users can delete their own buckets"
  on buckets for delete
  to authenticated
  using (auth.uid() = user_id);

-- ---------- bucket_label_from_text: shared truncation rule ----------
-- Exists so the 60-char cutoff isn't repeated across every call site that
-- derives a label from a question's text.

create or replace function bucket_label_from_text(source_text text)
returns text
language sql
immutable
as $$
  select case
    when length(source_text) > 60 then left(source_text, 57) || '…'
    else source_text
  end;
$$;

-- ---------- find_matching_bucket: nearest bucket in this conversation ----------
-- Mirrors match_own_recent_questions' shape - returns raw similarity and
-- lets the caller (bucket-assignment.ts) apply the threshold, same as
-- SIMILARITY_THRESHOLD in /api/ask does for match_questions.

create or replace function find_matching_bucket(
  target_conversation_id uuid,
  query_embedding vector(768)
)
returns table (id uuid, similarity float)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    b.id,
    1 - (q.embedding <=> query_embedding) as similarity
  from buckets b
  join questions q on q.id = b.representative_question_id
  where b.conversation_id = target_conversation_id
    and q.embedding is not null
  order by q.embedding <=> query_embedding
  limit 1;
$$;

-- ---------- move_question_to_bucket: manual override + auto-assignment's
-- "create a new bucket" path share this as the single place bucket
-- membership actually changes. security invoker: RLS on questions/buckets
-- ("own rows only") is what actually enforces ownership, same as
-- apply_answer_correction. target_bucket_id = null means "unlink into a
-- new standalone bucket". ----------

create or replace function move_question_to_bucket(
  target_question_id uuid,
  target_bucket_id uuid
)
returns table (bucket_id uuid, bucket_label text)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_conversation_id uuid;
  v_old_bucket_id uuid;
  v_question_text text;
  v_new_bucket_id uuid;
  v_remaining_count int;
  v_old_representative_id uuid;
  v_new_representative_id uuid;
  v_new_representative_text text;
begin
  select conversation_id, bucket_id, text
    into v_conversation_id, v_old_bucket_id, v_question_text
  from questions
  where id = target_question_id;

  if not found then
    raise exception 'question_not_found';
  end if;

  if target_bucket_id is not null then
    if not exists (
      select 1 from buckets
      where id = target_bucket_id and conversation_id = v_conversation_id
    ) then
      raise exception 'target_bucket_not_in_conversation';
    end if;
    v_new_bucket_id := target_bucket_id;
  else
    insert into buckets (conversation_id, user_id, label, representative_question_id)
    select v_conversation_id, user_id, bucket_label_from_text(v_question_text), target_question_id
    from questions
    where id = target_question_id
    returning id into v_new_bucket_id;
  end if;

  update questions set bucket_id = v_new_bucket_id where id = target_question_id;

  -- Clean up the bucket this question just left, if it actually left one.
  if v_old_bucket_id is not null and v_old_bucket_id <> v_new_bucket_id then
    select count(*) into v_remaining_count from questions where bucket_id = v_old_bucket_id;

    if v_remaining_count = 0 then
      delete from buckets where id = v_old_bucket_id;
    else
      select representative_question_id into v_old_representative_id
      from buckets where id = v_old_bucket_id;

      if v_old_representative_id = target_question_id then
        select id, text into v_new_representative_id, v_new_representative_text
        from questions
        where bucket_id = v_old_bucket_id
        order by created_at asc
        limit 1;

        update buckets
        set representative_question_id = v_new_representative_id,
            label = bucket_label_from_text(v_new_representative_text)
        where id = v_old_bucket_id;
      end if;
    end if;
  end if;

  return query select b.id, b.label from buckets b where b.id = v_new_bucket_id;
end;
$$;
