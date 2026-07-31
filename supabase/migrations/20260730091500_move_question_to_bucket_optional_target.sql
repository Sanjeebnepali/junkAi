-- target_bucket_id already accepted NULL at the SQL level (any uuid param
-- does, unless declared NOT NULL, which function params can't be) - this
-- just adds an explicit default so the generated TypeScript types mark it
-- optional instead of a required non-null string, letting callers omit it
-- to mean "unlink into a new standalone bucket" instead of fighting the
-- generated type with a cast.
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
