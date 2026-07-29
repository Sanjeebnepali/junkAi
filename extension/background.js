// Service worker. Owns all network access to the JunkAi backend - the
// content script never calls fetch() directly, it only ever messages here
// via chrome.runtime.sendMessage. Keeps the auth token and API base URL
// in one place instead of duplicated across every injected page.

importScripts("config.js"); // defines API_BASE_URL

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then(sendResponse)
    .catch((error) => sendResponse({ error: error?.message || "unknown_error" }));
  return true; // keep the message channel open for the async sendResponse above
});

async function handleMessage(message) {
  switch (message?.type) {
    case "GET_ENABLED":
      return { enabled: await isExtensionEnabled() };
    case "CHECK_BANK":
      return checkBank(message.question, message.category);
    case "SAVE_ANSWER":
      return saveCapturedAnswer(message.question, message.answer, message.category);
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

// Bounds how long a student can be stuck on "Checking JunkAi's answer
// bank..." if the backend hangs. checkOnly never touches the Mesh/HF
// fallback chain (only ever costs at most an embedding call + a synthesis
// call), so this is a generous ceiling, not a tight one.
const CHECK_BANK_TIMEOUT_MS = 9000;

class TimeoutError extends Error {}

async function fetchAsk(accessToken, payload) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHECK_BANK_TIMEOUT_MS);
  try {
    return await fetch(`${API_BASE_URL}/api/ask`, {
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
      throw new TimeoutError(`request to backend timed out after ${CHECK_BANK_TIMEOUT_MS}ms`);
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
    console.error("[JunkAi] token refresh failed", error);
    return null;
  }
}

async function callAsk(payload) {
  const { accessToken, refreshToken } = await getStoredTokens();
  if (!accessToken) {
    return { error: "not_connected" };
  }

  let response;
  try {
    response = await fetchAsk(accessToken, payload);
  } catch (error) {
    if (error instanceof TimeoutError) {
      console.warn(`[JunkAi] ${error.message}`);
      return { error: "timeout" };
    }
    console.error("[JunkAi] request to backend failed", error);
    return { error: "network_error" };
  }

  if (response.status === 401) {
    const newAccessToken = await refreshAccessToken(refreshToken);
    if (!newAccessToken) {
      await clearTokens();
      return { error: "reauth_required" };
    }
    try {
      response = await fetchAsk(newAccessToken, payload);
    } catch (error) {
      if (error instanceof TimeoutError) {
        console.warn(`[JunkAi] ${error.message}`);
        return { error: "timeout" };
      }
      console.error("[JunkAi] request to backend failed", error);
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
function checkBank(question, category) {
  return callAsk({ question, category, checkOnly: true });
}

// After-send opt-in save - the student already has a real answer from the
// AI platform on screen; this just persists it as-is (see capturedAnswer
// in /api/ask), no JunkAi generation involved.
function saveCapturedAnswer(question, answer, category) {
  return callAsk({ question, category, capturedAnswer: answer });
}
