# JunkAi — Progress Report

Last updated: 2026-07-28

## What JunkAi is

A shared AI answer bank for student coding help. Instead of every student generating a fresh AI answer, the app checks if a similar question was already asked (by anyone), and if so, has an AI synthesize the best answer from all past attempts — including ones a different student rejected, since a "bad" answer for one person might have the exact fix another person needs.

---

## ✅ What's working right now

**Backend / database (Supabase project "JunkAi")**
- `questions` and `answers` tables, with pgvector for similarity search
- Privacy-locked: a user can only read/write their own rows. No one can read another user's raw question or answer text directly — only the server (via a special admin key) can do cross-user matching, and it only ever sends back a final synthesized answer, never someone else's raw text
- Answers are never deleted, even if rejected — they're kept because a different student might need that exact same "wrong" answer later
- Deleting a question just hides it (soft delete), it isn't actually erased

**The core feature — asking a question (`/api/ask`)**
This is fully built and tested working end-to-end:
1. Your question gets turned into an "embedding" (a searchable fingerprint)
2. The server searches for similar past questions from anyone (not just you)
3. If a good match exists → AI reads all past answers to that similar question (including rejected ones) and writes one clean final answer, and **strips out any names/student IDs/emails** it notices in the old answers
4. If nothing similar exists → AI just answers your question fresh
5. Everything gets saved for future students

I tested this directly with two fake accounts and confirmed: cross-student matching works, one student can't read another's raw data, and the "use rejected answers" + "strip personal info" instructions actually work in practice, not just in theory.

**Basic app pages**: landing page, login, signup, and a dashboard where you can type a question and get a real answer back.

**Auth**: sign up / log in works, and it's built so a future phone app could use the exact same login system (not something tied only to the web browser).

**The redesigned dashboard look (the "Kimi-style" one you liked)** — now live in the real app, not just the demo
The resizable/collapsible sidebar, chat bubbles, copy/edit buttons, category chips, the wider layout, and the new fonts/colors are now built into the actual `/dashboard` route (`src/components/dashboard/*`, `src/app/dashboard/dashboard.css`), wired to real auth, real `/api/ask`, and a new `/api/questions` endpoint that lists your real question history for the sidebar (previously the sidebar's "history" only existed as fake seeded data in the demo). Login, signup, and the landing page were also restyled to the same design tokens (`globals.css`) so the whole app is visually consistent, not just the dashboard.

The design demo artifact (the standalone mockup shared earlier in chat) is now superseded — it was never real code to begin with (a single self-contained HTML/CSS/JS artifact, not part of this repo), so there's nothing to delete from the codebase. Treat it as a historical reference only; the real app is now the one source of truth for this design.

One deliberate simplification versus the demo: the demo faked multi-turn "sessions" (a sidebar entry could hold several back-and-forth messages). The sidebar still shows one entry per *question asked* rather than grouping multiple questions into a session - but answers themselves now do form a real linked chain under the hood (see feedback/corrections below), so this is narrower than it first sounds.

The demo's file-attach button was left out of the real app entirely, since there's no real file-analysis backend behind it (see below).

**👍/👎 feedback, corrections, and automatic repeat-question detection (`/api/feedback`, `/api/ask`)**
`/api/feedback` is fully real now, not a placeholder:
- 👍 increments upvotes and keeps the answer `accepted`
- 👎 increments downvotes, marks the answer `rejected`, and reveals a small "suggest a better answer" box right there in the chat
- Submitting a correction saves the student's replacement text as a **new** answer row linked to the same question, marks the old answer `superseded`, and marks the new one `accepted` - the old row is never deleted, since a different question might still find it useful later

On top of the explicit buttons, `/api/ask` now also does **implicit** feedback detection: if you ask a highly similar question (≥85% match) to one of your own from the last 15 minutes, the earlier answer automatically gets `possibly_unsatisfying = true`, its trust `confidence` score gets halved, it's marked `superseded`, and the new answer is linked back to it (`supersedes_answer_id`) - the same linking mechanism as an explicit correction, just triggered by the pattern instead of a click. This runs after the response is already sent to the student (via Next's `after()`), so it never adds latency to what they see. Tested live: asked "How do I reverse a string in Python?" then "How can I reverse a string in Python?" ~20s later, and confirmed the first answer's confidence dropped from 1 → 0.5 and got linked to the second.

**Privacy toggle - "Exclude from shared bank"**
Every question defaults to `is_shareable = true` (no popup, no extra step). Each sidebar history item now has a small eye icon (visible on hover, or always visible once excluded) that flips it to `false` immediately - no confirm dialog, just a plain-language tooltip explaining that it stops future matching but can't undo answers other students already received. Verified live: toggling it off is persisted in the database instantly, and `match_questions` (the function `/api/ask` uses for cross-user matching) already filters `is_shareable = true` at the database level, confirmed by reading its live deployed definition, not just the migration file.

---

## ❌ Not built yet

- **File/photo upload and analysis** — only faked in the original design demo; deliberately left out of the real dashboard (no attach button) since there's no real backend for it yet
- **Category-based search scoping** — the dashboard sends your chosen category (Python/JavaScript/Data Structures/Web Dev/Java) along with each question and it's saved on the row, but `match_questions` doesn't use it to scope similarity search yet — matching is still category-blind
- **Sidebar session grouping** — history is still one entry per question asked, not a growing multi-turn thread the way the design demo faked it (see note above)
- **Browser extension** (the "use it inside ChatGPT/Claude directly" idea) — not started, this was always planned for later
- **`/api/synthesize`** — this used to be planned as its own step, but that logic now lives inside `/api/ask` instead, so this route is just unused leftover at this point

---

## Known friction points

- **Email confirmation on signup**: Supabase's free email sending has a very low limit (a handful of emails per hour), so signing up real accounts can hit "rate limit exceeded." Two ways to fix when we get to it: turn off email confirmation for now (fine while testing, no real users yet), or I can manually confirm test accounts directly in the database.
- **AI model names change on us**: twice now, a Gemini model name that worked stopped working (Google discontinuing/restricting it). Fixed both times by switching to Google's "always current" model aliases instead of a fixed version number, which should make this less likely to happen again.

---

## Suggested next steps (pick whichever matters most to you)

1. **Turn off email confirmation** (or I keep manually confirming test accounts) so signing up isn't blocked by rate limits
2. **Wire up category tagging** into the real search matching, not just storage
3. **Group the sidebar by question chains** — now that corrections/repeat-detection link answers via `supersedes_answer_id`, the sidebar could show these as one growing thread instead of separate entries

---

## Useful facts for picking this back up later

- Project folder: `D:\JunkAi`
- Supabase project: "JunkAi" (id `mhvjrbovvmokcmzwuvzh`)
- Run locally: `npm run dev` from the project folder
- Everything so far is committed to git (see `git log`)
- Latest migration: `supabase/migrations/20260728090000_feedback_and_repeat_detection.sql` (adds `answers.possibly_unsatisfying`, `answers.confidence`, `answers.supersedes_answer_id`, and the `apply_answer_vote`/`apply_answer_correction`/`match_own_recent_questions` functions) - applied directly to the live project, not just written to a file
- The original design demo is now historical only - the real dashboard (`/dashboard`) is the current source of truth for this design
