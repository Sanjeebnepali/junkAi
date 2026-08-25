# Kwellix — Status Checklist

*Checked directly against the current code on August 11, 2026 — not against the older PROJECT_REPORT.md / PRE_LAUNCH_REPORT.md, which are stale on several points below (noted where relevant).*

## ✅ Not missing — built and verified in code

- [x] Core loop: embed → match (pgvector, hybrid BM25+vector) → synthesize (Gemini) → save
- [x] Rate limiting — `src/lib/rate-limit.ts`, 10 requests/min/user, enforced in `/api/ask` (the pre-launch report said this didn't exist; it does now)
- [x] Prompt-injection mitigation — `src/lib/sanitizer.ts` (`sanitizeInputText`, `wrapInSandboxXml`), used when building the synthesis prompt (also previously flagged missing; it's there)
- [x] Privacy policy + consent page — `/privacy`, covers GDPR/CCPA rights, data anonymization claims (also previously flagged missing; it's there)
- [x] Data export & account erasure endpoints — `/api/user/export`, hard-delete function referenced in the privacy page
- [x] Disposable-email blocking at signup — `src/lib/disposable-email.ts` (partial anti-sybil measure)
- [x] Embedding cache — memory + Redis tiers, cuts duplicate Gemini calls (reduces quota pressure, does not add a second provider — see gaps below)
- [x] Confidence-score system — votes, repeat-question signal, silent success, cross-user failure penalty, time decay
- [x] Topic-bucket conversation grouping
- [x] Web dashboard — chat thread, bucket control, feedback buttons, history sidebar
- [x] Mobile app wired to the real backend — same Supabase auth/session as web, real calls to `/api/ask`, `/api/feedback`, `/api/questions`, `/api/bucket` (corrected from an earlier stale claim in this thread)
- [x] MCP server — `mcp-server/index.ts`, exposes Kwellix to Cursor/VS Code/Claude Code, not browser-only
- [x] Admin page exists — `src/app/admin/page.tsx` (worth a look if you want to know what it currently shows)
- [x] Bank-evidence badge (built this session) — "N others hit this, M worked" collapsible summary, on web + mobile, derived from existing confidence data, no extra AI call
- [x] **Per-user vote dedup** (fixed 2026-08-26) — `answer_votes(user_id, answer_id)` unique table + rewritten `apply_answer_vote()`: first vote applies the score delta, a repeated identical vote is a no-op, switching a vote reverses the old delta and applies the new one. Verified against live data (`supabase/migrations/20260826090000_wire_answer_vote_dedup.sql`, applied to `mhvjrbovvmokcmzwuvzh`).
- [x] **Synthesis no longer Gemini-only** (fixed 2026-08-26) — `synthesizeAnswer()` used to call Gemini directly with zero fallback, even though it runs on *every* bank hit (the highest-frequency generation path, both in `checkOnly` and full-ask). It now shares `generateWithFallbackChain()` with fresh generation (`src/lib/answer-generation.ts`). Removes synthesis as the single biggest consumer of Gemini's shared daily generation quota. `npx tsc --noEmit` clean after the change; not yet exercised against a real quota-exhaustion event.
- [x] **Groq added as a new free tier, now first in the fallback chain** (added 2026-08-26) — `src/lib/groq.ts`, `openai/gpt-oss-20b` (free, no credit card, reported to match o3-mini on code gen). Chain is now Groq → Hugging Face → Gemini → Mesh. New `source_provider` value `groq_gpt_oss`, DB constraint widened (`supabase/migrations/20260826100000_groq_source_provider.sql`). `GROQ_API_KEY` created and added to local `.env.local`; **verified live end-to-end** with a direct API call — HTTP 200, correct model id confirmed, 82ms round trip, response shape (it's a reasoning model - separate `reasoning` field alongside `content`) confirmed compatible with the existing parsing code. `GROQ_API_KEY` also added to Vercel (Development + Production, via `vercel env add`, matching every other key's existing pattern). Migration applied to the live project (`mhvjrbovvmokcmzwuvzh`) and confirmed via `pg_get_constraintdef` - fully live, nothing left pending on this item.
- [x] **Answer style rewritten to a scannable flow format, not dense paragraphs** (fixed 2026-08-26) — `ANSWER_SYSTEM_INSTRUCTION` (`src/lib/answer-prompt.ts`) now mandates every answer break into 2-4 short **bolded labels** (e.g. **What it is:** / **Why:** / **Fix:**) each followed by one short line or numbered steps, instead of allowing dense prose for anything that isn't an obvious multi-step fix. The frontend renderer (`FormattedMessage.tsx`) already fully supported bold/numbered-list rendering - the old prompt just never asked the model to use it. Verified two ways: a direct Groq call on the exact production question that prompted this ("can you explain nullpoint"), and live in the actual dashboard (`npm run dev`) - asked 4 real questions end to end, watched the flow-formatted answers render correctly, including a real `internal_synthesis` bank match. Also fixed Mesh, which had its own separate hardcoded system prompt and never used the shared instruction at all - now all four providers (Groq, Hugging Face, Gemini, Mesh) share one voice.
- [x] **Chat scrollbar hidden, scrolling still works** (fixed 2026-08-26) — `.thread` and `.history-list` in `dashboard.css` (`scrollbar-width: none` + `::-webkit-scrollbar{display:none}`), plus `showsVerticalScrollIndicator={false}` on mobile's `ChatThread`/`HistoryPanel` `ScrollView`s for the same look there. Verified live in the dashboard - scrolled a real 4-question thread with no visible track at any point.

## ❌ Still missing — verified gaps, not stale claims

- [ ] **Three 2026-08-04 migrations still undeployed.** `vector_optimization_and_security`, `hybrid_search_rrf`, and `gdpr_hard_delete` exist locally but aren't applied to the live project — confirmed via `list_migrations` on 2026-08-26. Review and deploy, or confirm intentionally held back.
- [ ] **Automated tests.** Zero `*.test.*`/`*.spec.*` files anywhere in `src/`, `mobile/`, or `extension/`. The riskiest, most-branching code (`/api/ask`'s match/synthesize/fallback logic) has no coverage.
- [ ] **Single embedding provider.** `generateEmbedding()` (`src/lib/embeddings.ts`) is still Gemini-only (`gemini-embedding-001`), no fallback — the 2-tier cache cuts repeat calls but doesn't add a second provider, so a Gemini outage/quota exhaustion on *this* model still blocks every request (checkOnly included, since embedding runs before the checkOnly/full-ask split). Text generation no longer has this problem — see below.
- [ ] **Chrome Web Store submission.** `extension-checklist.md` is fully unchecked — the extension only runs side-loaded via developer mode, no store listing yet.
- [ ] **Bank-evidence badge doesn't reach the extension yet.** The `checkOnly` response (`AskCheckResponse`) used by the "check before you send" popup is a separate, smaller shape and doesn't carry `bankEvidence` — this session's UI change only landed on web + mobile.
- [ ] **Cold-start bank.** No cohort/class scoping — a brand-new group of users still hits "no match" almost every time in week one.
- [ ] **No instructor/anonymized-demand signal** — the one differentiator no consumer competitor (Chegg, Brainly, Copilot) offers isn't built yet.
- [ ] **No explicit trust surface for the extension's content script** — the privacy page covers data handling in prose, but doesn't directly address "why does this thing read my ChatGPT/Claude page" or link to source, which is the specific concern 2026 security coverage keeps raising about this class of extension.

## → Next, in order

**Tier 0 — close real integrity/security gaps before wider release**
1. ~~Add per-user vote dedup~~ — done 2026-08-26.
2. Extend `bankEvidence` into the extension's `checkOnly` path and popup UI, so the feature built this session isn't web/mobile-only.
3. Chrome Web Store prep — work through `extension-checklist.md` item by item, and write a narrow, literal purpose statement given the August 2026 policy on AI-platform-adjacent extensions.
4. Basic test coverage on `/api/ask`'s three branches (bank match, fresh-generation fallback, captured answer) — the highest-complexity, zero-coverage path in the app.
5. Decide on and deploy (or explicitly defer) the three undeployed 2026-08-04 migrations.

**Tier 1 — the differentiation moves that actually change the story**
5. Cohort/class-scoped bank mode, so a bank is useful on day one for a specific class/cohort instead of needing hundreds of strangers.
6. A short, direct trust page (or section) specifically about the extension's content script: what it reads, why, and a link to the source.
7. Instructor-facing anonymized "hot topics this week" signal.

**Tier 2 — resilience once 0/1 are done**
8. Second embedding provider, or an explicit, documented decision to accept the single-point-of-failure risk.
9. A second sanitization/hardening pass on synthesis inputs, now that the sanitizer's been running for a while and there's real traffic to check it against.
