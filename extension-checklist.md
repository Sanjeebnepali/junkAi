# Browser Extension Checklist

## Core Setup
- [ ] `manifest.json` — Manifest V3, correct `content_scripts` matches for chatgpt.com, claude.ai, gemini.google.com
- [ ] Permissions scoped correctly (`storage`, `activeTab`, `host_permissions` for your API domain only — nothing broader than needed)
- [ ] `config.js` — API base URL correctly switchable between local dev and production
- [ ] Extension loads cleanly via `chrome://extensions` (unpacked/dev mode), no console errors on load

## Site Detection & DOM Hooks
- [ ] Real (not placeholder) selectors filled in for chatgpt.com — input box, send button, response container
- [ ] Real selectors filled in for claude.ai — same three
- [ ] Real selectors filled in for gemini.google.com — same three
- [ ] Verified each site individually — selectors still match after a fresh reload (sites sometimes lazy-load DOM elements)
- [ ] Fallback/graceful failure if a selector doesn't match (e.g. site updated their layout) — extension shouldn't break the page or silently do nothing forever

## Auth
- [ ] "Connect extension" flow from `/dashboard` generates a token the popup can store
- [ ] Token stored in `chrome.storage.local`, sent as Bearer token on every API call
- [ ] Popup shows correct login/connected status
- [ ] On/off toggle in popup actually disables the content script behavior when off

## Before-Send: Bank Check
- [ ] Intercept fires correctly on send button click AND on Enter key (both paths covered)
- [ ] Captured question text sent to `background.js` → real `/api/ask` call (not the scaffold's console.log stub anymore)
- [ ] Loading indicator shows while waiting, styled per the black-and-white design
- [ ] Match found → popup shows synthesized answer with "Use this answer" / "Ask anyway" — both buttons tested
- [ ] "Use this answer" correctly prevents the message from being sent to the underlying AI
- [ ] "Ask anyway" correctly releases the original message through normally
- [ ] No match found → message sends through immediately, no noticeable delay/interruption

## After-Send: Save Opt-In
- [ ] `MutationObserver` correctly detects when the AI's response has finished rendering (not mid-stream)
- [ ] Answer text read correctly from the DOM for each site
- [ ] "Save this to help other students?" prompt appears, dismissible
- [ ] "Yes" correctly sends question + answer to backend, saved with correct source tagging
- [ ] "No" / dismiss correctly does nothing (no network call, confirmed via network tab)

## Data Integrity & Privacy
- [ ] Extension-submitted questions respect the same `is_shareable` default and privacy rules as the web app
- [ ] No student data (question/answer text) logged anywhere client-side beyond what's needed
- [ ] Confidence-score system applies to extension-sourced answers the same way it does web-sourced ones

## Cross-Site Consistency
- [ ] Same account/session recognized whether the student uses the extension or the web app (same data, same history)
- [ ] A question asked via the extension shows up correctly in the web app's dashboard/history afterward

## Resilience
- [ ] Extension doesn't crash or break the underlying page if the API is unreachable (timeout handled gracefully)
- [ ] Extension doesn't interfere with normal site usage when toggled off, or when no match/save action is happening

## Before Calling It Done
- [ ] Tested by someone other than you (fresh eyes catch UX confusion you won't notice)
- [ ] Academic-honesty framing note also present somewhere in the extension UI, not just the web app
- [ ] Extension icon/branding matches the black-and-white design system
