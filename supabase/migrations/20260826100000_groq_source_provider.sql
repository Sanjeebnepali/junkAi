-- Groq (gpt-oss-20b) is now the first tier in the shared fallback chain
-- (see src/lib/answer-generation.ts) - needs its own source_provider value,
-- same pattern as huggingface_qwen in 20260729140000.

alter table answers
  drop constraint answers_source_provider_check,
  add constraint answers_source_provider_check
    check (
      source_provider is null
      or source_provider = any (array[
        'internal_synthesis',
        'groq_gpt_oss',
        'huggingface_qwen',
        'mesh_api',
        'gemini_direct',
        'extension_capture'
      ])
    );
