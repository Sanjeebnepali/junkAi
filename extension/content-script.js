// Injected into every site listed in manifest.json's content_scripts
// matches. Site-specific selectors live in site-configs.js (loaded first,
// defines the global SITE_CONFIGS), kept separate since that list only
// grows as more platforms get verified.

// How long the DOM must stay quiet before a streaming response is
// considered "done" - these platforms render answers token-by-token, so
// the MutationObserver fires continuously while the model is still typing.
const RESPONSE_SETTLE_MS = 1500;
// Safety net - stop watching a response no matter what after this long, in
// case the selector never matches or the platform changes its markup.
const RESPONSE_WATCH_TIMEOUT_MS = 120000;
const SAVE_PROMPT_AUTO_DISMISS_MS = 30000;
// How many times (and how far apart) to re-check for the send button before
// giving up - covers the site re-rendering it (disabled/re-enabled, icon
// swap) during the CHECK_BANK round trip, which the querySelector at
// release time would otherwise just miss once and silently fail. Chosen to
// comfortably span a couple of render cycles without being noticeable.
const SEND_BUTTON_RETRY_ATTEMPTS = 5;
const SEND_BUTTON_RETRY_DELAY_MS = 150;

function getSiteConfig() {
  return SITE_CONFIGS[location.hostname] || null;
}

function extractInputText(inputEl) {
  if (!inputEl) return "";
  if ("value" in inputEl) return inputEl.value.trim();
  return (inputEl.textContent || "").trim();
}

function clearInput(inputEl) {
  if (!inputEl) return;
  if ("value" in inputEl) {
    inputEl.value = "";
  } else {
    inputEl.textContent = "";
  }
  inputEl.dispatchEvent(new Event("input", { bubbles: true }));
}

function sendToBackground(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => resolve(response || {}));
  });
}

// ---------- injected UI ----------

function removeById(id) {
  document.getElementById(id)?.remove();
}

function createButton(text, primary, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = primary ? "kwellix-btn kwellix-btn-primary" : "kwellix-btn";
  btn.textContent = text;
  btn.addEventListener("click", onClick);
  return btn;
}

/** Shared shell for the two answer-bearing popups (match found / used answer). */
function createAnswerPopup(id, headerText, answerText) {
  removeById(id);
  const popup = document.createElement("div");
  popup.id = id;
  popup.className = "kwellix-popup";

  const header = document.createElement("div");
  header.className = "kwellix-popup-header";
  header.textContent = headerText;

  const answerEl = document.createElement("div");
  answerEl.className = "kwellix-popup-answer";
  answerEl.textContent = answerText;

  popup.append(header, answerEl);
  return popup;
}

function showLoadingIndicator(anchorEl) {
  removeById("kwellix-loading");
  const el = document.createElement("div");
  el.id = "kwellix-loading";
  el.className = "kwellix-loading";
  el.textContent = "Checking Kwellix's answer bank…";
  anchorEl.insertAdjacentElement("afterend", el);
}

function showMatchPopup(anchorEl, { answer, matchCount }, { onUseAnswer, onAskAnyway }) {
  const popup = createAnswerPopup(
    "kwellix-match-popup",
    `Kwellix found ${matchCount} similar past question${matchCount === 1 ? "" : "s"}`,
    answer,
  );
  const actions = document.createElement("div");
  actions.className = "kwellix-popup-actions";
  actions.append(
    createButton("Use this answer", true, () => {
      removeById("kwellix-match-popup");
      onUseAnswer();
    }),
    createButton("Ask anyway", false, () => {
      removeById("kwellix-match-popup");
      onAskAnyway();
    }),
  );
  popup.appendChild(actions);
  anchorEl.insertAdjacentElement("afterend", popup);
}

function showUsedAnswerNotice(anchorEl, answer) {
  removeById("kwellix-match-popup");
  const popup = createAnswerPopup("kwellix-used-answer", "From Kwellix's shared answer bank", answer);
  popup.appendChild(createButton("Dismiss", false, () => removeById("kwellix-used-answer")));
  anchorEl.insertAdjacentElement("afterend", popup);
}

function showReleaseFailedNotice(anchorEl) {
  removeById("kwellix-release-failed");
  const el = document.createElement("div");
  el.id = "kwellix-release-failed";
  el.className = "kwellix-popup";
  el.textContent = "Couldn't resend automatically — please click send again.";
  anchorEl.insertAdjacentElement("afterend", el);
  window.setTimeout(() => removeById("kwellix-release-failed"), SAVE_PROMPT_AUTO_DISMISS_MS);
}

// background.js silently refreshes an expired token on every check - this
// only fires when that refresh itself failed (e.g. signed out everywhere),
// the one case that actually needs surfacing rather than quietly letting
// the message through like any other miss.
function showReauthNotice(anchorEl) {
  removeById("kwellix-reauth-notice");
  const el = document.createElement("div");
  el.id = "kwellix-reauth-notice";
  el.className = "kwellix-popup";
  el.textContent = "Kwellix's connection expired — reconnect from the extension popup.";
  anchorEl.insertAdjacentElement("afterend", el);
  window.setTimeout(() => removeById("kwellix-reauth-notice"), SAVE_PROMPT_AUTO_DISMISS_MS);
}

// Shown right after a successful SAVE_ANSWER, replacing the dismissed save
// prompt at the same anchor. The only moment the extension ever persists a
// question, so it's also the only moment a bucket control can attach to -
// re-renders itself in place after a successful move, same live feedback
// the webapp/mobile BucketControl gives.
function showBucketNotice(anchorEl, questionId, bucketId, bucketLabel, conversationBuckets) {
  removeById("kwellix-bucket-notice");
  const el = document.createElement("div");
  el.id = "kwellix-bucket-notice";
  el.className = "kwellix-popup kwellix-bucket-notice";

  const label = document.createElement("div");
  label.className = "kwellix-popup-header";
  label.textContent = `🔗 Linked to: ${bucketLabel}`;
  el.appendChild(label);

  const actions = document.createElement("div");
  actions.className = "kwellix-popup-actions";

  async function moveTo(targetBucketId) {
    const result = await sendToBackground({ type: "MOVE_BUCKET", questionId, targetBucketId });
    if (result?.error) {
      console.error("[Kwellix] failed to move bucket:", result.error);
      return;
    }
    showBucketNotice(anchorEl, questionId, result.bucketId, result.bucketLabel, result.conversationBuckets ?? []);
  }

  conversationBuckets
    .filter((bucket) => bucket.id !== bucketId)
    .forEach((bucket) => actions.appendChild(createButton(bucket.label, false, () => moveTo(bucket.id))));
  actions.append(
    createButton("Not related", false, () => moveTo(null)),
    createButton("Dismiss", false, () => removeById("kwellix-bucket-notice")),
  );

  el.appendChild(actions);
  anchorEl.insertAdjacentElement("afterend", el);
}

// Shown after a successful auto-save when there's no bucket info to
// report instead (showBucketNotice covers that case) - just enough
// feedback that something happened, nothing to interact with.
function showSavedNotice(anchorEl) {
  removeById("kwellix-saved-notice");
  const el = document.createElement("div");
  el.id = "kwellix-saved-notice";
  el.className = "kwellix-popup";
  el.textContent = "✓ Saved to Kwellix's answer bank";
  anchorEl.insertAdjacentElement("afterend", el);
  window.setTimeout(() => removeById("kwellix-saved-notice"), SAVE_PROMPT_AUTO_DISMISS_MS);
}

// ---------- before-send interception ----------

// Guards against the programmatic click below re-entering this same
// listener (it's bound to the same send button) and intercepting itself.
let releasingSend = false;

async function handlePossibleSend(event) {
  if (releasingSend) return; // this IS the release click - let it through

  const config = getSiteConfig();
  if (!config) return;

  const inputEl = document.querySelector(config.inputSelector);
  const questionText = extractInputText(inputEl);
  if (!questionText || !inputEl) return;

  // Must preventDefault/stopImmediatePropagation synchronously, before any
  // await below - once this handler yields, the click/keydown has already
  // finished dispatching and the site's own send already ran natively,
  // making preventDefault() a no-op. Every path below that still wants the
  // message to go out now does so explicitly via releaseSend(), since the
  // native send is unconditionally blocked here.
  event.preventDefault();
  event.stopImmediatePropagation();

  const { enabled } = await sendToBackground({ type: "GET_ENABLED" });
  if (enabled === false) {
    releaseSend(inputEl, questionText); // extension turned off - send normally
    return;
  }

  // Off-topic (not one of Kwellix's 5 coding categories, see
  // category-classifier.js): there's no bank to check, so never intercept
  // the send - just log the miss for demand-tracking and let it through.
  if (!classifyQuestion(questionText)) {
    sendToBackground({ type: "LOG_OFF_TOPIC", question: questionText });
    releaseSend(inputEl, questionText);
    return;
  }

  showLoadingIndicator(inputEl);
  const result = await sendToBackground({ type: "CHECK_BANK", question: questionText });
  removeById("kwellix-loading");

  if (result.error === "reauth_required") {
    // The one error worth telling the student about - background.js
    // already tried a silent refresh and it genuinely failed. Still never
    // blocks their message either way.
    showReauthNotice(inputEl);
    releaseSend(inputEl, questionText);
    return;
  }

  if (result.error || !result.matchCount) {
    // No match, or the check itself failed - never block the student
    // either way, just let the original message through.
    releaseSend(inputEl, questionText);
    return;
  }

  showMatchPopup(
    inputEl,
    { answer: result.answer, matchCount: result.matchCount },
    {
      onUseAnswer: () => {
        // Message never goes to the AI platform - show the bank's answer
        // directly and clear the input.
        showUsedAnswerNotice(inputEl, result.answer);
        clearInput(inputEl);
      },
      onAskAnyway: () => releaseSend(inputEl, questionText),
    },
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// The site can re-render the send button (disabled/re-enabled, swapped for
// a different icon) while we were awaiting the CHECK_BANK round trip - a
// single querySelector right at release time can land mid-re-render and
// miss it entirely. Retry a few times, a render cycle apart, before
// concluding it's genuinely gone rather than just transiently absent.
async function findClickableSendButton(sendButtonSelector) {
  for (let attempt = 0; attempt < SEND_BUTTON_RETRY_ATTEMPTS; attempt++) {
    const btn = document.querySelector(sendButtonSelector);
    if (btn && !btn.disabled) return btn;
    await sleep(SEND_BUTTON_RETRY_DELAY_MS);
  }
  return null;
}

async function releaseSend(inputEl, questionText) {
  const config = getSiteConfig();
  if (!config) return;

  const sendBtn = await findClickableSendButton(config.sendButtonSelector);
  if (!sendBtn) {
    // The original event is long gone (preventDefault'd back in
    // handlePossibleSend) - there's no way to resend automatically from
    // here, so at least tell the student instead of doing nothing visibly.
    showReleaseFailedNotice(inputEl);
    return;
  }

  releasingSend = true;
  sendBtn.click();
  releasingSend = false;

  watchForResponse(questionText);
}

// Capture phase, so this runs before the site's own click/keydown handlers
// - required to be able to preventDefault() the original send.
document.addEventListener(
  "click",
  (event) => {
    const config = getSiteConfig();
    if (!config) return;
    if (!event.target.closest(config.sendButtonSelector)) return;
    handlePossibleSend(event);
  },
  true,
);

document.addEventListener(
  "keydown",
  (event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    const config = getSiteConfig();
    if (!config) return;
    if (!event.target.closest(config.inputSelector)) return;
    handlePossibleSend(event);
  },
  true,
);

// ---------- after-send: auto-save ----------

// document.querySelector() (and a bare :last-of-type in the selector
// string) both return the first/an arbitrary match, not the
// chronologically last one, unless every match happens to share a parent -
// per-message containers usually don't. Explicitly take the last element
// of the full match list instead.
function getLatestResponseContainer(selector) {
  const all = document.querySelectorAll(selector);
  return all.length > 0 ? all[all.length - 1] : null;
}

function watchForResponse(questionText) {
  const config = getSiteConfig();
  if (!config) return;

  let settleTimer = null;
  const observer = new MutationObserver(() => {
    const container = getLatestResponseContainer(config.responseContainerSelector);
    if (!container) return;

    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      observer.disconnect();
      const answerText = (container.textContent || "").trim();
      if (answerText) {
        saveAnswer(questionText, answerText);
      }
    }, RESPONSE_SETTLE_MS);
  });

  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.setTimeout(() => observer.disconnect(), RESPONSE_WATCH_TIMEOUT_MS);
}

// Auto-saves every captured answer - there's no per-answer opt-in prompt,
// so a real study session never has to wait on one. The "delete" power
// students actually get lives on the webapp's History view (the existing
// is_shareable toggle), which already covers extension-captured rows
// since they land in the same questions/answers tables.
async function saveAnswer(questionText, answerText) {
  const config = getSiteConfig();
  const inputEl = config && document.querySelector(config.inputSelector);
  if (!inputEl) return;

  const result = await sendToBackground({
    type: "SAVE_ANSWER",
    question: questionText,
    answer: answerText,
  });
  if (result?.error) {
    console.error("[Kwellix] failed to save answer:", result.error);
    return;
  }
  if (result.questionId && result.bucketId && result.bucketLabel) {
    showBucketNotice(
      inputEl,
      result.questionId,
      result.bucketId,
      result.bucketLabel,
      result.conversationBuckets ?? [],
    );
  } else {
    showSavedNotice(inputEl);
  }
}
