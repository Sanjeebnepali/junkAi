-- Tags each answer with which path generated it (internal bank synthesis,
-- Mesh API, or direct Gemini fallback) - useful for debugging and cost
-- tracking. Nullable: student-authored corrections and any pre-existing
-- rows have no AI provider to attribute.

alter table answers
  add column if not exists source_provider text,
  add constraint answers_source_provider_check
    check (source_provider is null or source_provider in ('internal_synthesis', 'mesh_api', 'gemini_direct'));

comment on column answers.source_provider is
  'Which path generated this answer: internal_synthesis (matched from the bank), mesh_api, or gemini_direct (fallback chain). Null for student-authored corrections and rows written before this column existed.';
