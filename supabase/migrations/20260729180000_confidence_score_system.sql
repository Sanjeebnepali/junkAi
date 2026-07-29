-- Persistent, accumulating confidence system. Repurposes the existing
-- `confidence` column (numeric 0..1, multiplicative decay, added in
-- 20260728090000 and never actually read anywhere) into an unbounded
-- additive point score, and adds the provenance tracking needed to reward
-- answers that quietly keep working and penalize ones that keep failing
-- across different users - neither of which the old column could support.

-- ---------- answers: rename + repurpose confidence ----------

alter table answers rename column confidence to confidence_score;
alter table answers alter column confidence_score set default 0;
alter table answers drop constraint answers_confidence_check;
-- The old [0,1] trust-multiplier scale is meaningless on the new additive
-- one - reset every existing row to the new neutral baseline.
update answers set confidence_score = 0;
alter table answers add column confidence_updated_at timestamptz not null default now();

comment on column answers.confidence_score is
  'Running, accumulating trust score (unbounded, starts at 0). Adjusted by repeat-question detection (apply_repeat_signal), manual votes (apply_answer_vote), and the on-read sweep (resolve_confidence_signals) for silent success / repeated cross-user failure / decay. Used to weight synthesis in src/lib/answer-generation.ts.';
comment on column answers.confidence_updated_at is
  'When confidence_score last changed - drives the decay sweep in resolve_confidence_signals.';

-- ---------- provenance: which bank answers fed which synthesized answer ----------
-- Needed for two signals the old model couldn't support: "this answer was
-- shown and quietly never got repeated" (silent success) and "this answer
-- keeps failing for DIFFERENT people, not just one frustrated user"
-- (repeated cross-user failure). Never touched by user-scoped clients - RLS
-- enabled with zero policies (default deny); only the service-role client
-- (which bypasses RLS entirely) ever reads/writes this table, same
-- reasoning as match_questions in the privacy-model migration.

create table answer_matches (
  id uuid primary key default gen_random_uuid(),
  source_answer_id uuid not null references answers(id),
  resulting_answer_id uuid not null references answers(id),
  matched_user_id uuid,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

alter table answer_matches enable row level security;

create index answer_matches_source_idx on answer_matches (source_answer_id);
create index answer_matches_unresolved_idx on answer_matches (created_at) where resolved_at is null;

comment on table answer_matches is
  'One row per (bank answer, new question) pairing where that answer was pulled into a synthesis. Resolved once repeat_window has elapsed since created_at, by resolve_confidence_signals.';

-- ---------- apply_repeat_signal: replaces the old multiply-by-0.5 decay ----------
-- Called via the user-scoped client from repeat-detection.ts - same-user
-- only, so RLS ("own questions only") naturally scopes both updates, same
-- as every other invoker-rights function here.

create or replace function apply_repeat_signal(old_answer_id uuid, new_answer_id uuid)
returns void
language sql
security invoker
set search_path = public
as $$
  update answers
  set
    possibly_unsatisfying = true,
    status = 'superseded',
    confidence_score = confidence_score - 3,
    confidence_updated_at = now()
  where id = old_answer_id;

  update answers
  set
    supersedes_answer_id = old_answer_id,
    confidence_score = confidence_score + 5,
    confidence_updated_at = now()
  where id = new_answer_id;
$$;

-- ---------- apply_answer_vote: manual feedback is now a secondary nudge ----------
-- Same signature/shape as the original (20260728090000) - just adds a
-- smaller confidence_score adjustment alongside the existing upvote/
-- downvote counters, so manual clicks nudge the score rather than being
-- the primary signal.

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
    end,
    confidence_score = case
      when vote_kind = 'upvote' then confidence_score + 2
      when vote_kind = 'downvote' then confidence_score - 2
      else confidence_score
    end,
    confidence_updated_at = case
      when vote_kind in ('upvote', 'downvote') then now()
      else confidence_updated_at
    end
  where id = target_answer_id
    and vote_kind in ('upvote', 'downvote')
  returning *;
$$;

-- ---------- record_answer_matches: provenance bookkeeping ----------
-- Called via supabaseAdmin from /api/ask right after a synthesized answer
-- is saved - deliberately cross-user (source answers usually belong to
-- other students), so this must run with the service role, not a user JWT.

create or replace function record_answer_matches(
  resulting_answer_id uuid,
  source_answer_ids uuid[],
  matched_user_id uuid
)
returns void
language sql
security invoker
set search_path = public
as $$
  insert into answer_matches (source_answer_id, resulting_answer_id, matched_user_id)
  select unnest(source_answer_ids), resulting_answer_id, matched_user_id;
$$;

-- ---------- resolve_confidence_signals: the on-read sweep ----------
-- Called opportunistically via after() on every /api/ask request (see
-- route.ts) rather than a dedicated cron - there's no existing scheduler
-- in this project, and after() already proves out the same "deferred,
-- non-blocking, request-triggered" shape for repeat-detection. The partial
-- index on unresolved matches keeps each run's working set small.

create or replace function resolve_confidence_signals(
  repeat_window interval default '15 minutes',
  decay_after interval default '90 days',
  decay_amount numeric default 1
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  multi_user_penalty constant numeric := -5;
  multi_user_threshold constant int := 2;
begin
  -- Silent success: an answer that was shown via synthesis and never led
  -- to a repeat once the window fully elapsed. +1 per qualifying event,
  -- aggregated per source answer (a source can resolve several at once).
  update answers a
  set confidence_score = a.confidence_score + counts.n,
      confidence_updated_at = now()
  from (
    select am.source_answer_id, count(*) as n
    from answer_matches am
    join answers r on r.id = am.resulting_answer_id
    where am.resolved_at is null
      and am.created_at < now() - repeat_window
      and r.possibly_unsatisfying = false
    group by am.source_answer_id
  ) counts
  where a.id = counts.source_answer_id;

  update answer_matches am
  set resolved_at = now()
  from answers r
  where r.id = am.resulting_answer_id
    and am.resolved_at is null
    and am.created_at < now() - repeat_window
    and r.possibly_unsatisfying = false;

  -- Repeated failure across different users: stronger signal than one
  -- frustrated user retrying. For every source answer with a newly-
  -- resolving failed match, if its failed matches (this sweep plus history)
  -- now span >= 2 distinct users, apply one larger penalty per source.
  update answers a
  set confidence_score = a.confidence_score + multi_user_penalty,
      confidence_updated_at = now()
  from (
    select am.source_answer_id
    from answer_matches am
    join answers r on r.id = am.resulting_answer_id
    where am.resolved_at is null
      and am.created_at < now() - repeat_window
      and r.possibly_unsatisfying = true
    group by am.source_answer_id
  ) newly_failed
  where a.id = newly_failed.source_answer_id
    and (
      select count(distinct am2.matched_user_id)
      from answer_matches am2
      join answers r2 on r2.id = am2.resulting_answer_id
      where am2.source_answer_id = newly_failed.source_answer_id
        and r2.possibly_unsatisfying = true
    ) >= multi_user_threshold;

  update answer_matches am
  set resolved_at = now()
  from answers r
  where r.id = am.resulting_answer_id
    and am.resolved_at is null
    and am.created_at < now() - repeat_window
    and r.possibly_unsatisfying = true;

  -- Decay: nudge long-untouched scores toward neutral (0), never past it,
  -- so an answer that was right a year ago doesn't stay artificially
  -- trusted forever without ever being re-tested.
  update answers
  set confidence_score = case
        when confidence_score > 0 then greatest(confidence_score - decay_amount, 0)
        else least(confidence_score + decay_amount, 0)
      end,
      confidence_updated_at = now()
  where confidence_updated_at < now() - decay_after
    and confidence_score <> 0;
end;
$$;
