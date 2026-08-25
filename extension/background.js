// Service worker. Owns all network access to the Kwellix backend - the
// content script never calls fetch() directly, it only ever messages here
// via chrome.runtime.sendMessage. Keeps the auth token and API base URL
// in one place instead of duplicated across every injected page.

importScripts("config.js"); // defines API_BASE_URL

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then(sendResponse)
    .catch((error) => sendResponse({ error: error?.message || "unknown_error" }));
  return true; // keep the message channel open for the async sendResponse above
});

async function handleMessage(message, sender) {
  switch (message?.type) {
    case "GET_ENABLED":
      return { enabled: await isExtensionEnabled() };
    case "CHECK_BANK":
      return checkBank(message.question, message.category);
    case "SAVE_ANSWER":
      return saveCapturedAnswer(message.question, message.answer, message.category, sender.tab?.id);
    case "MOVE_BUCKET":
      return moveBucket(message.questionId, message.targetBucketId, sender.tab?.id);
    case "LOG_OFF_TOPIC":
      return logOffTopic(message.question);
    default:
      throw new Error(`unknown message type: ${message?.type}`);
  }
}

async function getStoredTokens() {
  const stored = await chrome.storage.local.get(["authToken", "refreshToken"]);
  return { accessToken: stored.authToken || null, refreshToken: stored.refreshToken || null };
}

async function storeTokens(accessToken, refreshToken) {
  await chrome.storage.local.set({ authToken: accessToken, refreshToken });
}

async function clearTokens() {
  await chrome.storage.local.remove(["authToken", "refreshToken"]);
}

async function isExtensionEnabled() {
  const stored = await chrome.storage.local.get("extensionEnabled");
  // Default to enabled - a student who installs the extension and never
  // opens the popup should get the feature, not silence.
  return stored.extensionEnabled !== false;
}

// Which chat session each tab is currently in, so a capture-and-save on
// that tab joins the same conversation (and gets a real sibling-bucket
// list) as the last one, instead of starting a fresh conversation every
// time. Backed by chrome.storage.session rather than a plain in-memory
// Map, because Chrome kills an idle MV3 service worker after ~30s and a
// plain Map would lose every tab's mapping on that restart - which
// happens routinely between two real messages in the same tab, not just
// on rare full-browser-restarts. Session storage survives that; it still
// clears when the browser itself closes, which is fine since nothing
// depends on continuity past that point.
async function getConversationId(tabId) {
  if (tabId === undefined) return undefined;
  const stored = await chrome.storage.session.get(`conversationId:${tabId}`);
  return stored[`conversationId:${tabId}`];
}

async function setConversationId(tabId, conversationId) {
  if (tabId === undefined) return;
  await chrome.storage.session.set({ [`conversationId:${tabId}`]: conversationId });
}

// Every bucket seen so far on each tab, so the post-save notice can offer
// "move to a sibling bucket" the same way the webapp/mobile chat threads
// do from their own loaded messages - the content script has no such list
// of its own, since it never renders a persistent history of captures.
// Same chrome.storage.session backing as get/setConversationId, for the
// same reason.
async function getBuckets(tabId) {
  if (tabId === undefined) return [];
  const stored = await chrome.storage.session.get(`buckets:${tabId}`);
  return stored[`buckets:${tabId}`] ?? [];
}

async function rememberBucket(tabId, bucketId, bucketLabel) {
  if (tabId === undefined || !bucketId || !bucketLabel) return [];
  const buckets = await getBuckets(tabId);
  if (!buckets.some((bucket) => bucket.id === bucketId)) {
    buckets.push({ id: bucketId, label: bucketLabel });
  }
  await chrome.storage.session.set({ [`buckets:${tabId}`]: buckets });
  return buckets;
}

// Both maps above are keyed by tab id with no natural end on their own -
// clear a tab's entries once it's actually closed instead of letting them
// accumulate in session storage for the rest of the browser session.
chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove([`conversationId:${tabId}`, `buckets:${tabId}`]);
});

// Bounds how long a student can be stuck on "Checking Kwellix's answer
// bank..." (or a bucket move) if the backend hangs. checkOnly never
// touches the Mesh/HF fallback chain (only ever costs at most an embedding
// call + a synthesis call), so this is a generous ceiling, not a tight one.
const API_CALL_TIMEOUT_MS = 9000;

class TimeoutError extends Error {}

async function fetchApi(path, accessToken, payload) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_CALL_TIMEOUT_MS);
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new TimeoutError(`request to ${path} timed out after ${API_CALL_TIMEOUT_MS}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

// An access token lasts about an hour - rather than making the student
// reconnect every time it expires, trade the stored refresh token in for a
// new pair via our own backend (never talks to Supabase directly - see
// src/app/api/auth/refresh) and store the result. Only returns null when
// refresh itself genuinely fails (e.g. the student signed out everywhere),
// which is the one case that actually needs surfacing to them.
async function refreshAccessToken(refreshToken) {
  if (!refreshToken) return null;
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    await storeTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch (error) {
    console.error("[Kwellix] token refresh failed", error);
    return null;
  }
}

async function callApi(path, payload) {
  const { accessToken, refreshToken } = await getStoredTokens();
  if (!accessToken) {
    return { error: "not_connected" };
  }

  let response;
  try {
    response = await fetchApi(path, accessToken, payload);
  } catch (error) {
    if (error instanceof TimeoutError) {
      console.warn(`[Kwellix] ${error.message}`);
      return { error: "timeout" };
    }
    console.error("[Kwellix] request to backend failed", error);
    return { error: "network_error" };
  }

  if (response.status === 401) {
    const newAccessToken = await refreshAccessToken(refreshToken);
    if (!newAccessToken) {
      await clearTokens();
      return { error: "reauth_required" };
    }
    try {
      response = await fetchApi(path, newAccessToken, payload);
    } catch (error) {
      if (error instanceof TimeoutError) {
        console.warn(`[Kwellix] ${error.message}`);
        return { error: "timeout" };
      }
      console.error("[Kwellix] request to backend failed", error);
      return { error: "network_error" };
    }
  }

  if (!response.ok) {
    return { error: `request_failed_${response.status}` };
  }
  return response.json();
}

// Read-only bank check for the before-send interception - never saves,
// never generates a fresh answer on a miss (see checkOnly in /api/ask).
// Not conversation-scoped - it never persists a question, so there's
// nothing to join a session with.
function checkBank(question, category) {
  return callApi("/api/ask", { question, category, checkOnly: true });
}

// After-send opt-in save - the student already has a real answer from the
// AI platform on screen; this just persists it as-is (see capturedAnswer
// in /api/ask), no Kwellix generation involved. Joins this tab's current
// conversation if it has one, and remembers whatever the response comes
// back with so the next save on this tab joins the same one.
async function saveCapturedAnswer(question, answer, category, tabId) {
  const result = await callApi("/api/ask", {
    question,
    category,
    capturedAnswer: answer,
    conversationId: await getConversationId(tabId),
  });
  if (result?.conversationId && tabId !== undefined) {
    await setConversationId(tabId, result.conversationId);
  }
  if (result?.error) return result;
  return { ...result, conversationBuckets: await rememberBucket(tabId, result.bucketId, result.bucketLabel) };
}

// Manual bucket override from the post-save "🔗 Linked to: …" notice - see
// content-script.js's showBucketNotice.
async function moveBucket(questionId, targetBucketId, tabId) {
  const result = await callApi("/api/bucket", { questionId, targetBucketId });
  if (result?.error) return result;
  return { ...result, conversationBuckets: await rememberBucket(tabId, result.bucketId, result.bucketLabel) };
}

// Fire-and-forget demand-tracking for a question content-script.js's
// classifier didn't recognize as one of Kwellix's coding categories - never
// surfaced to the student either way (see the off-topic branch in
// handlePossibleSend), so a failure here (e.g. not connected yet) is just
// silently dropped, same as any other miss.
function logOffTopic(question) {
  return callApi("/api/off-topic", { question });
}
