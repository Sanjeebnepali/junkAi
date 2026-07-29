-- Hugging Face (Qwen2.5-Coder-32B-Instruct) is now the primary fresh-
-- generation fallback, tried before Gemini direct and Mesh - needs its own
-- source_provider value so it's tracked separately from the others.

alter table answers
  drop constraint answers_source_provider_check,
  add constraint answers_source_provider_check
    check (
      source_provider is null
      or source_provider = any (array[
        'internal_synthesis',
        'huggingface_qwen',
        'mesh_api',
        'gemini_direct',
        'extension_capture'
      ])
    );
