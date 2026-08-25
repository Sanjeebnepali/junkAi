const enabledToggle = document.getElementById("enabledToggle");
const tokenInput = document.getElementById("tokenInput");
const saveTokenBtn = document.getElementById("saveTokenBtn");
const disconnectBtn = document.getElementById("disconnectBtn");
const connectionStatus = document.getElementById("connectionStatus");

async function refreshStatus() {
  const stored = await chrome.storage.local.get(["extensionEnabled", "authToken"]);
  enabledToggle.checked = stored.extensionEnabled !== false;

  const connected = Boolean(stored.authToken);
  connectionStatus.textContent = connected ? "Connected" : "Not connected";
  connectionStatus.classList.toggle("kwellix-status-connected", connected);
  disconnectBtn.hidden = !connected;
}

enabledToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ extensionEnabled: enabledToggle.checked });
});

// The dashboard's "Connect extension" button copies {accessToken,
// refreshToken} as JSON. Falling back to treating the paste as a bare
// access token keeps this working for anyone who copied before the
// connect flow started including a refresh token - it just won't be able
// to silently refresh itself, same as before.
function parsePastedTokens(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.accessToken) {
      return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
    }
  } catch {
    /* not JSON - fall through to legacy bare-token handling below */
  }
  return { accessToken: raw, refreshToken: undefined };
}

saveTokenBtn.addEventListener("click", async () => {
  const raw = tokenInput.value.trim();
  if (!raw) return;

  const { accessToken, refreshToken } = parsePastedTokens(raw);
  if (!accessToken) return;

  await chrome.storage.local.set({ authToken: accessToken, refreshToken });
  tokenInput.value = "";
  refreshStatus();
});

disconnectBtn.addEventListener("click", async () => {
  await chrome.storage.local.remove(["authToken", "refreshToken"]);
  refreshStatus();
});

refreshStatus();
