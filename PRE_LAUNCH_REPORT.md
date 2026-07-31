# JunkAi — Pre-Launch Status Report

Scope: this covers readiness for the planned 2-hour, 5–10 tester pilot, plus a
separate look at what a *wider* (public/Chrome Web Store) release would still
need. For the general "what is this project and how does it work" writeup,
see `PROJECT_REPORT.md`.

## 1. What's Done

**Core product (built before this session):** embed → match → synthesize →
save loop on Gemini + pgvector, owner-only RLS privacy model, the
persistent/behavioral confidence-score system (repeat-signal, silent-success,
cross-user-failure penalty, decay), topic-bucket conversation grouping, the
18-site browser extension, and the web dashboard. Full detail in
`PROJECT_REPORT.md`.

**This session's work:**
- **Category-aware off-topic handling** (trimmed from a larger proposed
  spec — see memory `project_category_aware_passthrough_scope`): a new
  `off_topic_questions` table (`supabase/migrations/20260731100000_off_topic_questions.sql`),
  a new `POST /api/off-topic` route, and `extension/category-classifier.js` —
  a word-boundary keyword classifier wired into `content-script.js` so
  non-coding sends skip the bank check entirely (no interception, no wasted
  Gemini call) and just get logged for demand-tracking. `/api/ask` itself
  was deliberately left unchanged.
- **Found and are fixing two pre-launch bugs**, both "works on my machine"
  traps that would have silently broken the pilot:
  - `extension/config.js` had `DEV_MODE = true`, hardcoding every request to
    `localhost:3000`. Being made env-aware.
  - `signup/page.tsx` doesn't handle Supabase's "email confirmation
    required" state — if it's on, signup silently bounces the user back to
    `/login` with no explanation. Being verified/fixed.
- **Pilot plan finalized:** a scheduled 2-hour window (not "test whenever")
  to make the free-tier Gemini quota (20 calls/day, shared across the whole
  app, no fallback on the embedding step) an expected constraint rather than
  a stumbled-into outage; 2–3 testers briefed to seed the cold-start bank
  with a deliberate ask → re-ask cycle so the synthesis path actually fires
  during the pilot instead of only "intake → fresh generation"; live log
  watching for the full window; invite copy reviewed for missing
  logistics (signup link, unpacked-extension install steps, connect flow).

## 2. What's Missing Before Publishing

**Before the pilot goes out (blocking):**
- [ ] Confirm the `DEV_MODE` fix is committed *and* the extension zip is
  rebuilt from the fixed code — rebuilding from a stale checkout re-breaks
  everything that was just fixed.
- [ ] Confirm Supabase's email-confirmation setting and that signup handles
  whichever state it's in.
- [ ] Push the pending migrations (this session's `off_topic_questions` plus
  the already-pending bucket/conversation-grouping ones) to close the
  local/remote drift noted in memory (`project_supabase_migration_drift`).

**Before anything wider than a known-tester pilot:**
- No rate limiting anywhere in the stack (confirmed — grepped `src/` for
  throttle/rate-limit logic, found none). Every route trusts "one valid
  bearer token = unlimited requests."
- No automated tests anywhere in the project (confirmed via glob — zero
  `*.test.*`/`*.spec.*` files outside `node_modules`). Fine for a pilot this
  size driven by manual QA; a real gap for anything bigger.
- No privacy policy / consent screen beyond the academic-honesty note.
  That note is enough for known, briefed testers; it is not informed
  consent for the general public, given the product's core mechanic is
  showing one student's past (possibly rejected) answer to another student.
- No Chrome Web Store listing — the extension can only be side-loaded via
  developer mode. A real public release means a Web Store submission and
  review, which scrutinizes exactly the kind of broad host permissions
  (18 chat sites) this extension needs.
- Mobile app (`mobile/`) is an early Expo scaffold, not wired to the shared
  backend — not part of what's being tested in this pilot and shouldn't be
  implied as ready in any pilot communication.

## 3. Known Problems Still There (accepted, not fixed)

These were discussed and deliberately deferred rather than missed:

- **No embedding fallback.** `generateEmbedding()` is Gemini-only with zero
  fallback; once the 20/day quota is hit, the *entire* app breaks (not just
  answer generation) since every question — including every extension
  `checkOnly` ping — needs an embedding first. Mitigation for this pilot is
  scheduling + manual "we hit the wall, come back tomorrow," not
  engineering. A cross-provider fallback was evaluated and rejected: a
  different embedding model doesn't share a comparable vector space, so
  mixing Gemini and Hugging Face embeddings in the same `vector(768)` column
  would silently produce meaningless similarity scores, not a smaller bank —
  a real fix would mean a full re-embed or a separate matching partition,
  both too heavy for a pilot.
- **The category classifier is crude by design** (keyword + word-boundary
  regex only, no embedding-based fallback). Genuine coding questions with no
  language/framework name in them (e.g. "how do I reverse a string") will
  fall through to the off-topic branch. Accepted as a safe failure mode —
  the student still gets an answer and still gets the save prompt — with the
  explicit plan to revisit only once `off_topic_questions` shows real
  volume of misclassified coding questions (target: don't touch it below
  ~20% of logged rows looking like false negatives).
- **Cold-start bank.** With no synthetic seed data (a standing decision on
  this project) and only a handful of testers, most pilot questions will hit
  "no match → fresh generation" rather than exercising synthesis. Mitigated
  for this specific pilot via a scripted ask/re-ask, but it's an inherent
  property of any small early cohort, not something that's actually solved.

## 4. Threats

Ranked by relevance to the actual pilot, not by theoretical severity —
several of these are real design gaps but low-risk *specifically because*
the pilot is 5–10 known, briefed testers.

**Real for this pilot:**
- **Cost exposure via the Mesh API fallback.** Mesh requires a real prepaid
  balance and there is no per-request budget cap or circuit breaker
  anywhere in `src/lib/mesh.ts` or `/api/ask`. A retry loop bug or a
  misbehaving extension instance hammering the fallback chain could run up
  real charges with nothing to stop it. Worth a manual balance check during
  (or a hard cap before) the pilot window.
- **No rate limiting anywhere** compounds the Gemini-quota fragility above —
  one misbehaving client (buggy tab, a testers' script, or an errant retry)
  can burn the day's entire shared quota alone, taking the pilot down for
  everyone else early.

**Real, but low blast-radius at pilot scale — worth naming before any wider release:**
- **Self-vote confidence gaming.** Verified in
  `20260729180000_confidence_score_system.sql`: `apply_answer_vote` has no
  per-user dedup and no rate limit — nothing stops a single user from
  calling `/api/feedback` with the same `answerId`/`upvote` repeatedly to
  push their own answer's `confidence_score` arbitrarily high. Because RLS
  scopes voting to answers on your *own* questions, this can't be used to
  attack someone else's answer directly — but a self-inflated score still
  gets picked up as `[HIGH CONFIDENCE]` by `synthesizeAnswer()` and shown to
  *other* students during cross-user synthesis. At pilot scale, trusted
  testers have no reason to do this; at any real scale, it's a genuine
  integrity hole in the one signal the whole confidence system depends on.
- **Cross-user prompt injection via the shared bank.** `synthesizeAnswer()`
  interpolates raw past-answer text — including student-written corrections
  and extension-captured content scraped from arbitrary external chat
  sites — directly into the LLM prompt with no sanitization or delimiting
  beyond plain string concatenation. A deliberately adversarial "correction"
  could attempt to steer what the model tells a *different* student later.
  Not exploitable by accident, and irrelevant for 5–10 trusted testers who
  have no incentive to try it — but it's a real property of "every past
  attempt, including junk, gets fed back into someone else's prompt" that a
  wider, untrusted user base would need addressed.
- **PII redaction is instruction-based, not enforced.** The synthesis prompt
  tells the model not to include names/emails/student IDs it notices in
  source material, but nothing verifies compliance. Reasonable as a
  first-layer mitigation; not something to rely on once the bank has real
  volume from strangers.
- **Sybil-friendly signup** compounds both of the above — creating a second
  account is just another email address, so the vote-gaming and
  off-topic-log-spam risks scale with however easy it is to mint fresh
  identities. Not a concern for a pilot of known people invited by name.

**Not a bug, but a disclosure point:** the extension's content scripts run
on 18 major AI chat platforms and can read/manipulate those pages. That's
inherent to how the "check before you send" feature works, not a flaw — but
testers clicking past Chrome's "not from the Web Store" warning are
trusting unreviewed code with that reach, and the invite doesn't currently
say so explicitly.

## Bottom Line

The pilot-blocking items (§2, first list) are small and already in motion.
Everything in §3 and the pilot-scale threats in §4 are accepted, reasoned
tradeoffs for a 2-hour test with known people — not oversights. The
wider-release items (§2 second list, and the "real at scale" threats in §4)
are the actual punch list for anything beyond this pilot: rate limiting,
per-user vote dedup, prompt-injection hardening on synthesis input, and a
real privacy/consent surface are the four that matter most before this goes
in front of strangers.
