-- The browser extension can save an answer that came from ChatGPT/Claude/
-- Gemini's own response (student opted in after the fact), not something
-- JunkAi generated - needs its own source_provider value so it's tracked
-- separately from internal_synthesis/mesh_api/gemini_direct.

alter table answers
  drop constraint answers_source_provider_check,
  add constraint answers_source_provider_check
    check (
      source_provider is null
      or source_provider = any (array[
        'internal_synthesis',
        'mesh_api',
        'gemini_direct',
        'extension_capture'
      ])
    );
