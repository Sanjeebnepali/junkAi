# JunkAi — Project Report

## 1. What This Project Is

**JunkAi** is a shared AI answer bank for student coding/technical help. It is
explicitly **not** a replacement for ChatGPT/Claude/Gemini/etc. — it's a thin
layer that sits *in front of* whichever AI a student already uses.

The core idea: every time a student asks a coding question, most AI tools
generate a brand-new answer from zero, even if hundreds of other students
already asked something nearly identical. JunkAi keeps every attempt —
including the "junk" ones that a particular student rejected — because an
answer that failed one person may be exactly what a different person needs
(usefulness is per-person, not universal). When a new question comes in that
matches something already in the bank, an AI reads the prior attempts (good
*and* bad, labeled by confidence) and synthesizes one clean answer instead of
generating from scratch. That synthesis step is far cheaper than a full fresh
generation, so the whole system is designed to survive on free-tier API quotas.

## 2. Why It Was Built

- **Token/cost efficiency**: cosine-similarity vector search is near-free;
  full AI generation is not. Checking the bank first and only synthesizing
  (rather than generating fresh) when there's a real match keeps API usage
  low enough to run on free tiers (Supabase free tier, Gemini free tier).
- **Nothing gets thrown away**: a downvoted/"rejected" answer is never
  deleted, only marked — it stays in the bank because it might still solve a
  different student's variation of the problem.
- **Meet students where they already are**: rather than asking students to
  switch tools, Phase 2 of the roadmap builds a browser extension that
  injects directly into ChatGPT/Claude/Gemini/etc.'s own chat UI.
- **Academic honesty, addressed head-on**: the product is framed explicitly
  as debugging/concept help, not "get the finished assignment answer" — this
  framing note appears on the landing page, the dashboard composer, and the
  extension popup, specifically to protect students from academic-integrity
  issues and to keep the product distinct from homework-answer mills.

The original plan is captured in `roadmap.md` at the repo root — this report
describes what was actually implemented against that plan.

## 3. Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Web app / API | Next.js 16 (App Router), React 19, TypeScript | One repo for frontend + API routes; free to host on Vercel |
| Styling | Tailwind CSS v4 + hand-written CSS (`dashboard.css`) | Fast iteration |
| Database | Supabase (Postgres) | Free tier, built-in Auth, generous limits |
| Vector search | `pgvector` extension inside Supabase Postgres | No separate vector DB needed |
| Auth | Supabase Auth (JWT access/refresh tokens) | Handles signup/login and session refresh out of the box |
| Embeddings | Google Gemini (`gemini-embedding-001`, 768 dimensions) | Free tier, good enough for similarity search |
| Answer synthesis | Google Gemini (`gemini-flash-latest`) | Cheap, fast, used for both fresh generation and synthesis |
| Fresh-answer fallback chain | Hugging Face (`Qwen2.5-Coder-32B-Instruct`) → Gemini direct → Mesh API (`gpt-4o` via meshapi.ai) | Resilience: three independent providers so a single outage/quota exhaustion never blocks a student |
| Browser extension | Chrome Manifest V3, vanilla JS (no build step) | Injects into 18 different AI chat sites |
| Mobile app | Expo (React Native) scaffold | Early-stage, same backend API |

Environment variables required (see `.env.local.example`):
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and optionally
`HUGGINGFACE_API_KEY` / `MESH_API_KEY`.

## 4. System Architecture

### 4.1 The core flow (`POST /api/ask`)

1. Authenticate the request via a Supabase-issued bearer token.
2. Embed the incoming question with Gemini (`generateEmbedding`).
3. **Bank check (cheap, always runs)**: `match_questions()` — a Postgres
   function using pgvector cosine similarity — finds up to 5 candidate past
   questions with similarity ≥ `0.75`, scoped to shareable, non-deleted rows,
   optionally filtered by category.
4. **If matches exist** → pull every linked answer (regardless of
   accepted/rejected/superseded status) and hand them to Gemini with a
   confidence label per answer (`synthesizeAnswer`). The model is instructed
   to lead with high-confidence fixes and only warn about (never recommend)
   low-confidence ones.
5. **If no matches** → `generateFreshAnswerWithFallback` tries, in order:
   Hugging Face Qwen2.5-Coder → direct Gemini → Mesh API — each with its own
   timeout, falling through silently on failure so the student only ever
   sees one clean error if *all three* are down.
6. The question + answer are saved (via a user-scoped Supabase client, so
   Row-Level Security enforces ownership), the question is auto-assigned to
   a topic "bucket" within its chat session, and two background jobs run
   after the response is sent (`next/server`'s `after()`):
   - **Repeat-question detection** — did this same user just re-ask a
     near-duplicate question in the last 15 minutes? If so, that's implicit
     evidence the earlier answer didn't help.
   - **Confidence-signal bookkeeping** — records which bank answers fed this
     synthesis (for later reward/penalty) and opportunistically sweeps
     pending signals.

Two special request modes reuse the same route without polluting it:
- `checkOnly` — read-only bank check used by the extension's "check before
  you send" button. Never saves anything, never falls through to the
  fresh-generation fallback chain (a check that goes nowhere shouldn't burn
  API credits).
- `capturedAnswer` — the extension captured what ChatGPT/Claude/etc. actually
  said and the student opted to save it verbatim into the bank; no
  matching/synthesis/generation happens.

### 4.2 The self-reinforcing confidence system

Rather than a single up/down vote count, every answer carries a
**persistent, accumulating `confidence_score`** (`supabase/migrations/...confidence_score_system.sql`), adjusted by:

- **Manual votes** (small nudge: ±2)
- **Repeat-question signal** (a user re-asking suggests the old answer
  failed: old answer −3 and marked `superseded`, new answer +5)
- **Silent success** — an answer used in a synthesis that *nobody* re-asked
  about within the resolution window gets +1 per instance
- **Repeated cross-user failure** — if an answer's synthesis keeps leading to
  re-asks from ≥2 *different* students (not just one frustrated person), a
  larger −5 penalty applies
- **Decay** — scores untouched for 90+ days drift back toward neutral (0),
  so an answer that was right a year ago doesn't stay artificially trusted
  forever

This all runs via an `answer_matches` provenance table plus a
`resolve_confidence_signals()` Postgres function invoked opportunistically on
every `/api/ask` request (no cron infrastructure needed).

### 4.3 Privacy model

Raw question/answer text is **never** readable cross-user through the
public/anon Supabase client. Row-Level Security (owner-only `select`/`insert`/`update`, no client-facing `delete`) is enabled on every table. Cross-user
matching for synthesis only happens server-side via the Supabase
**service-role key**, which is never exposed to the browser. Students can
also mark a question `is_shareable: false` to exclude it from ever being
matched into someone else's synthesis, and "deleting" a question is a soft
delete (`deleted_at`) — the row itself is kept because other students may
already have received an answer whose provenance traces back to it.

### 4.4 Topic buckets / conversation grouping

A **conversation** is one chat session (created lazily on the first
question). Within it, each question auto-joins a **bucket** — an
embedding-similarity topic cluster distinct from the cross-user matching
threshold (bucket-join threshold 0.78, vs. 0.75 for bank matches and 0.85 for
same-user repeat detection — intentionally different tightness for three
different jobs). Students can manually move a question to a sibling bucket
or unlink it into a new one; the Postgres function `move_question_to_bucket`
is the single place bucket membership changes, keeping the bucket's label
and "representative question" in sync and garbage-collecting empty buckets.

### 4.5 Browser extension

Manifest V3 extension (`extension/`) injected into 18 AI chat sites
(ChatGPT, Claude, Gemini, Perplexity, Grok, Copilot, DeepSeek, Poe, and
others). Architecture:
- `content-script.js` + `site-configs.js` — per-site DOM selectors, watches
  the input box, and on send intercepts with a "🔍 Check shared answers
  first" popup. Waits for the platform's own streaming response to settle
  (a MutationObserver "quiet period"), then offers to save that answer back
  to the bank.
- `background.js` — the only part of the extension that talks to the network.
  Owns the stored access/refresh token pair, silently refreshes via
  `/api/auth/refresh` on a 401 instead of forcing the student to reconnect
  every ~hour, and tracks which conversation/bucket each browser tab is
  currently in (in-memory, lost on service-worker restart by design — not a
  correctness issue).
- `popup.html`/`popup.js` — the toolbar popup for connecting the extension to
  a JunkAi account and toggling it on/off.

### 4.6 Web dashboard

Next.js App Router pages under `src/app/dashboard`, with components in
`src/components/dashboard/`: `DashboardShell`, `Sidebar` (question history),
`ChatThread`, `Composer` (with category picker and the academic-honesty
note), `BucketControl` (manual topic regrouping UI), `HistoryItem`,
`TryAsking` (empty-state prompts), and `FeedbackButtons` (👍/👎 + correction
flow). Auth pages live under `src/app/(auth)/login` and `/signup`.

### 4.7 Mobile app

An Expo/React Native scaffold under `mobile/` intended to reuse the same
backend API and shared TypeScript types — early stage relative to the web app.

## 5. Data Model (Supabase/Postgres)

Built up incrementally across 11 migrations in `supabase/migrations/`:

- `questions` — text, embedding (`vector(768)`), category, `is_shareable`,
  `deleted_at`, `conversation_id`, `bucket_id`
- `answers` — text, `status` (`accepted`/`rejected`/`superseded` enum),
  `is_synthesized`, `upvotes`/`downvotes`, `confidence_score`,
  `confidence_updated_at`, `supersedes_answer_id`, `source_provider`
  (`internal_synthesis` / `huggingface_qwen` / `gemini_direct` / `mesh_api` /
  `extension_capture`)
- `conversations` — one row per chat session
- `buckets` — one row per topic cluster within a conversation, with a
  `representative_question_id`
- `answer_matches` — provenance table linking source bank answers to the
  synthesized answers they fed, used purely for confidence scoring
- Postgres functions: `match_questions`, `find_matching_bucket`,
  `move_question_to_bucket`, `match_own_recent_questions`,
  `apply_repeat_signal`, `apply_answer_vote`, `apply_answer_correction`,
  `record_answer_matches`, `resolve_confidence_signals`

## 6. Build History (Chronological)

1. **Scaffold** — Next.js + Supabase backend bootstrapped
2. **Gemini wiring** — embeddings + synthesis client
3. **API-first restructure** — pulled logic into `/api` routes so the same
   backend could later serve the web app, extension, and mobile client
4. **Owner-only RLS** — locked down cross-user data access at the database
   level
5. **Service-role client** — enabled the one legitimate case of cross-user
   reads (bank matching) via a server-only admin client
6. **Full `/api/ask` flow** — embed → match → synthesize → save, end to end
7. **Progress report / handoff checkpoint**
8. **Browser extension + dashboard redesign** — feedback/correction loop,
   category-scoped matching
9. **Empty-state UX + fallback chain** — added Hugging Face as the primary
   no-match fallback ahead of Gemini
10. **Extension resilience fixes** — hung backend calls, stale send-button
    race conditions
11. **Confidence-score system** — replaced a simple multiplicative decay
    with the persistent, accumulating, provenance-based scoring described
    in §4.2
12. **Production branding + URL wiring**
13. **Logo marks + Ctrl/Cmd+K shortcut**
14. **Academic-honesty framing** — added across web app, dashboard, and
    extension per the roadmap's own honesty notes
15. **Extension auth-token expiry fix** — silent refresh instead of forcing
    manual reconnection (most recent commit)

In parallel, uncommitted work in progress (per current working tree) adds a
**conversation/bucket grouping subsystem** (schema + `BucketControl` UI +
`bucket-assignment.ts` + three follow-up migration fixes for a PL/pgSQL
column-collision bug) and a `mobile/` Expo app skeleton.

## 7. Notable Engineering Decisions

- **Two-tier similarity thresholds, not one**: bank-matching (0.75),
  bucket-joining (0.78), and same-user repeat detection (0.85) are
  deliberately different — each is a different question ("is this related
  enough to reuse?" vs. "is this the same topic?" vs. "did they just ask
  this again?") and conflating them would either over- or under-match.
- **Confidence is earned from behavior, not a single vote**: repeat-question
  patterns and silent success/failure across *different* users are weighted
  more heavily than one person's up/down click, since one frustrated user
  retrying isn't as strong a signal as the same answer failing several
  independent people.
- **Nothing is hard-deleted** except empty buckets — questions and answers
  use soft deletes/status changes because their provenance may already be
  baked into another student's synthesized answer.
- **Provider fallback chain is silent to the student**: each provider's
  individual failure is logged server-side only; the student either gets an
  answer or one clear "all providers are down" message, never a raw stack
  trace or provider-specific error.
- **No synthetic seed data**: the answer bank is only ever populated by real
  student questions — it was deliberately never bulk-seeded with
  AI-generated Q&A, so empty-state UX (`TryAsking`) was solved on the UI side
  instead.

## 8. Known Constraints

- Running entirely on free tiers: no Supabase dev branches (Pro-only
  feature), Gemini capped at 20 calls/day on the free tier — both directly
  shape the fallback-chain and caching design above.
- The Supabase **remote** project currently has migrations applied that
  don't exist in local `supabase/migrations/` — local and remote schema are
  not fully in sync as of this report.
- The mobile app is an early Expo scaffold, not yet functionally wired to
  the shared backend.
