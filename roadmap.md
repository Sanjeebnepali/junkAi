# Project Roadmap: Shared AI Answer Bank for Student Coding Help

## 1. Core Concept (Recap)

**Positioning: this is a layer that sits ON TOP of existing AI tools — not a replacement for them.** A student keeps using ChatGPT, Claude, Gemini, or whatever they already prefer. The product quietly sits between the student and whichever AI they use.

For students asking coding/assignment questions, instead of every student generating a fresh AI answer from scratch (burning tokens, often unsatisfying), the system:

1. Checks if a similar question was already asked — on ANY platform, by ANY student
2. If yes → AI reads ALL past attempts on that topic — including rejected/"junk" answers, not just the one final accepted answer — and synthesizes the best answer for THIS new question. (Something one student marked as unhelpful may contain exactly what a different student needs — usefulness is per-person, not universal, so nothing gets discarded.)
3. If no → generates a fresh answer, and saves EVERY version (including corrections and rejected attempts) to the shared bank
4. Everything scoped to one niche (student coding help) to keep matching accurate

**Two-step architecture — why this doesn't burn heavy tokens:**
- **Step A (cheap, near-free):** The new question is converted into an embedding (a number pattern) and compared against saved past questions using vector math. This is NOT an AI "thinking" step — it's fast pattern matching, effectively free.
- **Step B (light AI use, only when needed):** Only if relevant matches are found does an AI briefly read that focused set of past attempts (junk + good) and synthesize an answer. Because it's working from focused prior material instead of starting from zero, this uses far fewer tokens than a fresh full conversation would.

---

## 2. Core Algorithm / Working Flow

```
Student asks question
        ↓
[Step 1] Convert question into an embedding (vector representation)
        ↓
[Step 2] Search vector database for similar past questions
        ↓
   Found strong match(es)?
   ├── YES → Pull all related past answers/refinements
   │         → Send to AI: "Here are N prior answers to similar
   │           questions — synthesize the single best, correct,
   │           up-to-date answer for this new question"
   │         → Return synthesized answer (cheap, fast, no fresh
   │           generation needed)
   │
   └── NO  → Generate fresh answer via AI API
             → Save question + answer as new entry in vector DB
             → (Later) if a student marks it unsatisfying and
               refines it, save the improved version too —
               this is how the bank gets smarter over time
        ↓
[Step 3] Student rates answer (👍/👎 or "still stuck")
        ↓
   Every attempt gets stored — 👍 AND 👎 both. A 👎 answer is
   NOT deleted or discarded: it stays in the bank tagged as
   "rejected by this student," because it may be exactly what a
   different student (with a different need) is looking for.
        ↓
   If 👎 → student can ask follow-up → the improved version is
           saved too, linked to the original question — so the
           full chain (junk attempts + corrections + final good
           answer) is preserved, not just the last one
```

This is a **RAG (Retrieval-Augmented Generation)** pattern — a well-established, provable architecture, not experimental.

---

## 3. Tech Stack (Zero-Budget Friendly)

| Layer | Tool | Why | Cost |
|---|---|---|---|
| Frontend (web app) | Next.js (React) | Free, fast to build, good for both web app + landing page | Free |
| Backend/API | Next.js API routes or a lightweight Node/Express server | Keeps everything in one repo early on | Free |
| Database (structured data: users, questions, ratings) | Supabase (Postgres) | You already have this connected; free tier is generous | Free |
| Vector search (finding "similar" past questions) | Supabase pgvector extension | Built into Supabase Postgres — no separate vector DB needed | Free |
| AI for answer synthesis | Gemini 2.5 Flash API | Free tier, high daily limits, good enough quality for synthesis tasks | Free |
| AI for embeddings (turning text into vectors) | Gemini Embedding API (or `text-embedding-004`) | Needed to power the similarity search | Free tier |
| Auth | Supabase Auth | Handles student login/signup out of the box | Free |
| Hosting | Vercel | One-click deploy for Next.js | Free |
| Browser extension (Phase 2, for connecting to ChatGPT/Claude/Gemini directly) | Chrome Extension (Manifest V3), plain JS | Injects "Check shared bank first" button into existing AI chat UIs | Free |

---

## 4. Main Plugins/Integrations (so users connect their existing AI)

**Phase 1 — Standalone web app (no plugin needed yet)**
Students just use your web app directly. Simplest to build and test first.

**Phase 2 — Browser extension**
This is the "main plugin" you're asking about. It lets a student stay inside ChatGPT/Claude/Gemini's own chat window and still benefit:

- Detects when student is typing a coding question on chatgpt.com / claude.ai / gemini.google.com
- Adds a small button: "🔍 Check shared answers first"
- If clicked: queries your backend, shows the synthesized answer in a popup — before they burn tokens on the AI itself
- If nothing found: lets them send it to the AI as normal, and (with permission) captures the final good answer to contribute back to the bank

**Phase 3 — VS Code extension (optional, later)**
Since it's coding-focused, a VS Code extension that surfaces relevant fixes right in the editor could be a strong differentiator later — not needed for MVP.

---

## 5. Build Roadmap (Phases)

**Phase 0 — Setup (Week 1)**
- Set up GitHub repo
- Set up Supabase project (Postgres + pgvector + Auth)
- Get Gemini API key (free tier)
- Deploy a blank Next.js app to Vercel

**Phase 1 — MVP Web App (Weeks 2-4)**
- Student signup/login
- Ask a question → check vector DB for similar questions → synthesize or generate fresh answer
- Save every Q&A into the database with embeddings
- Simple 👍/👎 feedback on answers
- Launch quietly to your own classmates/club for real testing

**Phase 2 — Refinement Loop (Weeks 5-6)**
- If 👎, let student ask a follow-up/correction
- Save the improved final answer, linked to the original question
- Add basic categorization (e.g., "Python," "Java," "Data Structures," "Web Dev") to keep matching tight

**Phase 3 — Browser Extension (Weeks 7-9)**
- Build the Chrome extension described above
- Connect it to your existing backend (same Supabase + API)
- This is what lets students use ChatGPT/Claude directly but still tap your shared bank

**Phase 4 — Growth (Ongoing)**
- Expand categories beyond coding (still within "student help," e.g. math, general assignments) once the coding niche proves itself
- Add lightweight moderation (flag copied/plagiarized-looking answers)
- Track token/time saved as a shareable stat for marketing ("students saved X hours this month")

---

## 6. Step-by-Step Prompts to Start Building

Use these one at a time with an AI coding assistant (Claude Code, Cursor, etc.) to scaffold each part:

**Prompt 1 — Project scaffold:**
> "Create a Next.js 14 app with TypeScript and Tailwind CSS. Set up a Supabase client using environment variables. Create a basic page layout with a header, a question input box, and an answer display area."

**Prompt 2 — Database schema:**
> "Write a Supabase SQL migration that creates: (1) a `questions` table with columns for id, user_id, text, embedding (vector type via pgvector), category, created_at; (2) an `answers` table with question_id, text, is_synthesized (boolean), status (enum: 'accepted', 'rejected', 'superseded'), upvotes, downvotes, created_at. Every answer row is kept permanently regardless of status — rejected answers are never deleted, only marked, since they may still be useful to a different question/user later. Enable the pgvector extension and add a similarity search function using cosine distance."

**Prompt 3 — Embedding + similarity search:**
> "Write a Next.js API route `/api/ask` that: takes a student's question text, generates an embedding using Gemini's embedding API, searches the Supabase `questions` table for the top 5 most similar past questions using pgvector cosine similarity, and returns the matches with their linked answers."

**Prompt 4 — Answer synthesis:**
> "Write a Next.js API route `/api/synthesize` that takes a new question and an array of past similar Q&A pairs, sends them to the Gemini API with a prompt instructing it to synthesize one clean, correct, final answer from the prior attempts, and returns the result. If no similar questions are found, fall back to generating a fresh answer directly."

**Prompt 5 — Feedback loop:**
> "Add a 👍/👎 feedback component under each answer. On 👎, show a text box for the student to describe what's wrong or ask a follow-up. Save the follow-up as a new linked answer entry tied to the original question_id."

**Prompt 6 — Browser extension (Phase 3, later):**
> "Create a Chrome Extension (Manifest V3) that detects when the active tab is chatgpt.com, claude.ai, or gemini.google.com. Inject a floating button near the chat input labeled 'Check shared answers first.' On click, send the current input box text to [your API URL]/api/ask and display the result in a popup overlay on the page."

---

## 7. Honest Notes to Keep in Mind

- Start with ONE category (e.g., just Python/coding errors) before expanding, even within the student niche — keeps the vector search accurate with less data
- Be explicit in your UI that this is for **debugging/concept help**, not "submit my assignment and get the finished solution" — protects you from academic dishonesty concerns
- Free tiers (Supabase, Gemini) will comfortably handle your first 100-500 users — revisit costs only once you're past that
