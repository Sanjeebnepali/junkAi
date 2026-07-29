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

async function getAuthToken() {
  const stored = await chrome.storage.local.get("authToken");
  return stored.authToken || null;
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

async function callAsk(payload) {
  const token = await getAuthToken();
  if (!token) {
    return { error: "not_connected" };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHECK_BANK_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/ask`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === "AbortError") {
      console.warn(`[JunkAi] request to backend timed out after ${CHECK_BANK_TIMEOUT_MS}ms`);
      return { error: "timeout" };
    }
    console.error("[JunkAi] request to backend failed", error);
    return { error: "network_error" };
  } finally {
    clearTimeout(timeoutId);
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
