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

async function callAsk(payload) {
  const token = await getAuthToken();
  if (!token) {
    return { error: "not_connected" };
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/ask`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    console.error("[JunkAi] request to backend failed", error);
    return { error: "network_error" };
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
