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

---

## ⚠️ Built, but not connected to the real app yet

**The redesigned dashboard look (the "Kimi-style" one you liked)**
Everything you saw and gave feedback on — the resizable sidebar, chat bubbles, copy/edit buttons, the wider layout, the fixed fonts and colors — **only exists in a separate demo page**, not in the real app. The actual JunkAi app you'd run right now still looks like the older, plainer design from before that redesign conversation.

**What this means**: all that design work is essentially a blueprint that still needs to be rebuilt into the real code. It's not wasted — we know exactly what it should look like — it's just not there yet.

---

## ❌ Not built yet

- **👍/👎 feedback and follow-up corrections** — there's a button for it in the app, but the backend behind it (`/api/feedback`) doesn't actually do anything yet (it's a placeholder)
- **File/photo upload and analysis** — only faked in the design demo; no real version exists (would need new work: file storage + AI that can read images)
- **Category-based search scoping** — the idea of tagging questions as "Python", "Java", etc. to keep matches accurate exists in the plan but isn't fully wired into the real search yet
- **Browser extension** (the "use it inside ChatGPT/Claude directly" idea) — not started, this was always planned for later
- **`/api/synthesize`** — this used to be planned as its own step, but that logic now lives inside `/api/ask` instead, so this route is just unused leftover at this point

---

## Known friction points

- **Email confirmation on signup**: Supabase's free email sending has a very low limit (a handful of emails per hour), so signing up real accounts can hit "rate limit exceeded." Two ways to fix when we get to it: turn off email confirmation for now (fine while testing, no real users yet), or I can manually confirm test accounts directly in the database.
- **AI model names change on us**: twice now, a Gemini model name that worked stopped working (Google discontinuing/restricting it). Fixed both times by switching to Google's "always current" model aliases instead of a fixed version number, which should make this less likely to happen again.

---

## Suggested next steps (pick whichever matters most to you)

1. **Rebuild the real dashboard to match the Kimi-style demo** — biggest visible gap between what you've approved and what actually exists
2. **Build `/api/feedback` for real** — so 👍/👎 and corrections actually save
3. **Turn off email confirmation** (or I keep manually confirming test accounts) so signing up isn't blocked by rate limits
4. **Wire up category tagging** into the real search

---

## Useful facts for picking this back up later

- Project folder: `D:\JunkAi`
- Supabase project: "JunkAi" (id `mhvjrbovvmokcmzwuvzh`)
- Run locally: `npm run dev` from the project folder
- Everything so far is committed to git (6 commits, see `git log`)
- The design demo (not yet real code): the artifact link shared earlier in our chat — ask me to pull it back up if you've lost it
