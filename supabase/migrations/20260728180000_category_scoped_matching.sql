-- Scope similarity search to the asker's chosen category first, so a
-- Python question doesn't match against a similarly-worded Java one.
-- Falls back to searching every category when no category was given, or
-- when the category is too sparse (fewer than 3 candidates) to be a
-- meaningful search pool on its own - better a loose cross-category match
-- than no match at all.

-- Adding a new parameter via CREATE OR REPLACE does not replace a function
-- with a different arg count - it creates a second overload. Drop the old
-- 2-arg signatures explicitly first so exactly one version of each
-- function exists afterward.
drop function if exists match_questions(vector, integer);
drop function if exists match_own_recent_questions(vector, integer);

create or replace function match_questions(
  query_embedding vector(768),
  match_count int default 5,
  filter_category text default null
)
returns table (
  id uuid,
  text text,
  category text,
  similarity float
)
language plpgsql
stable
security invoker
set search_path = public, extensions
as $$
declare
  min_category_results constant int := 3;
  scoped_candidate_count int;
begin
  if filter_category is not null then
    select count(*) into scoped_candidate_count
    from questions
    where questions.embedding is not null
      and questions.is_shareable = true
      and questions.deleted_at is null
      and questions.category = filter_category;

    if scoped_candidate_count >= min_category_results then
      return query
        select
          questions.id,
          questions.text,
          questions.category,
          1 - (questions.embedding <=> query_embedding) as similarity
        from questions
        where questions.embedding is not null
          and questions.is_shareable = true
          and questions.deleted_at is null
          and questions.category = filter_category
        order by questions.embedding <=> query_embedding
        limit match_count;
      return;
    end if;
  end if;

  return query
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
end;
$$;

create or replace function match_own_recent_questions(
  query_embedding vector(768),
  match_count int default 5,
  filter_category text default null
)
returns table (
  id uuid,
  text text,
  category text,
  similarity float
)
language plpgsql
stable
security invoker
set search_path = public, extensions
as $$
declare
  min_category_results constant int := 3;
  scoped_candidate_count int;
begin
  if filter_category is not null then
    select count(*) into scoped_candidate_count
    from questions
    where questions.embedding is not null
      and questions.deleted_at is null
      and questions.created_at >= now() - interval '15 minutes'
      and questions.category = filter_category;

    if scoped_candidate_count >= min_category_results then
      return query
        select
          questions.id,
          questions.text,
          questions.category,
          1 - (questions.embedding <=> query_embedding) as similarity
        from questions
        where questions.embedding is not null
          and questions.deleted_at is null
          and questions.created_at >= now() - interval '15 minutes'
          and questions.category = filter_category
        order by questions.embedding <=> query_embedding
        limit match_count;
      return;
    end if;
  end if;

  return query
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
end;
$$;
