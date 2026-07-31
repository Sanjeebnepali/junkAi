-- RETURNS TABLE (bucket_id uuid, bucket_label text) implicitly declares
-- bucket_id/bucket_label as plpgsql variables scoped to the whole function
-- body, which collide with questions.bucket_id wherever it was referenced
-- unqualified below - caught via direct testing (42702 ambiguous column
-- reference). Every questions.bucket_id reference is now qualified.
create or replace function move_question_to_bucket(
  target_question_id uuid,
  target_bucket_id uuid default null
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
  select questions.conversation_id, questions.bucket_id, questions.text
    into v_conversation_id, v_old_bucket_id, v_question_text
  from questions
  where questions.id = target_question_id;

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

  if v_old_bucket_id is not null and v_old_bucket_id <> v_new_bucket_id then
    select count(*) into v_remaining_count from questions where questions.bucket_id = v_old_bucket_id;

    if v_remaining_count = 0 then
      delete from buckets where id = v_old_bucket_id;
    else
      select representative_question_id into v_old_representative_id
      from buckets where id = v_old_bucket_id;

      if v_old_representative_id = target_question_id then
        select questions.id, questions.text into v_new_representative_id, v_new_representative_text
        from questions
        where questions.bucket_id = v_old_bucket_id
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
