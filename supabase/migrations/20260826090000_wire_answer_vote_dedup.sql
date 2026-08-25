-- Finishes 20260804130000_one_vote_per_user.sql, which created answer_votes
-- with its UNIQUE(user_id, answer_id) constraint but never gave it RLS
-- policies or wired it into apply_answer_vote() - so nothing ever wrote to
-- it, the unique constraint could never fire, and a user could still vote
-- on the same answer any number of times, each call still incrementing
-- upvotes/downvotes and confidence_score. This migration is the actual fix.

-- ---------- answer_votes: RLS so an invoker-rights call can write its own
-- row. Same ownership model as questions/answers elsewhere in this file:
-- a user only ever touches their own vote. No delete policy - changing a
-- vote is an update (see apply_answer_vote below), never a removal. ----------

create policy "Users can view their own votes"
  on answer_votes for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own votes"
  on answer_votes for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own votes"
  on answer_votes for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------- apply_answer_vote: replaces the always-increment version from
-- 20260729180000. Re-casting the same vote is now a no-op (nothing
-- double-counts); switching a vote reverses the old counter/score delta
-- and applies the new one, so the answer reflects the caller's current
-- opinion, not the sum of every click they ever made.
--
-- The parameter is aliased into requested_vote immediately and never
-- referenced again by its bare name - it shares a name with
-- answer_votes.vote_kind, and an unqualified reference to a plpgsql
-- parameter/column pair that collide raises "ambiguous column reference"
-- (42702) the first time the branch actually runs, not at deploy time. Hit
-- this exact class of bug in move_question_to_bucket; qualifying instead of
-- renaming was tried there and was easy to miss a spot on, so this function
-- avoids the bare name entirely instead. ----------

create or replace function apply_answer_vote(target_answer_id uuid, vote_kind text)
returns setof answers
language plpgsql
security invoker
set search_path = public
as $$
declare
  requested_vote text := vote_kind;
  caller_id uuid := auth.uid();
  prior_vote text;
begin
  if requested_vote not in ('upvote', 'downvote') or caller_id is null then
    return;
  end if;

  -- RLS-gated existence check: if the caller can't see this answer (not
  -- their own question), stop here rather than recording an answer_votes
  -- row for an answer the update below is about to fail to touch anyway.
  if not exists (select 1 from answers where answers.id = target_answer_id) then
    return;
  end if;

  select av.vote_kind into prior_vote
  from answer_votes av
  where av.user_id = caller_id
    and av.answer_id = target_answer_id;

  if prior_vote is null then
    insert into answer_votes (user_id, answer_id, vote_kind)
    values (caller_id, target_answer_id, requested_vote);
  elsif prior_vote = requested_vote then
    return query select * from answers where answers.id = target_answer_id;
    return;
  else
    update answer_votes
    set vote_kind = requested_vote
    where answer_votes.user_id = caller_id
      and answer_votes.answer_id = target_answer_id;
  end if;

  return query
  update answers
  set
    upvotes = upvotes
      + case when requested_vote = 'upvote' then 1 else 0 end
      - case when prior_vote = 'upvote' then 1 else 0 end,
    downvotes = downvotes
      + case when requested_vote = 'downvote' then 1 else 0 end
      - case when prior_vote = 'downvote' then 1 else 0 end,
    status = case
      when requested_vote = 'upvote' then 'accepted'::answer_status
      when requested_vote = 'downvote' then 'rejected'::answer_status
      else answers.status
    end,
    confidence_score = confidence_score
      + case when requested_vote = 'upvote' then 2 when requested_vote = 'downvote' then -2 else 0 end
      - case when prior_vote = 'upvote' then 2 when prior_vote = 'downvote' then -2 else 0 end,
    confidence_updated_at = now()
  where answers.id = target_answer_id
  returning *;
end;
$$;
