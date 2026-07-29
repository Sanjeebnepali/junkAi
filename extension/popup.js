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
  connectionStatus.classList.toggle("junkai-status-connected", connected);
  disconnectBtn.hidden = !connected;
}

enabledToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ extensionEnabled: enabledToggle.checked });
});

saveTokenBtn.addEventListener("click", async () => {
  const token = tokenInput.value.trim();
  if (!token) return;
  await chrome.storage.local.set({ authToken: token });
  tokenInput.value = "";
  refreshStatus();
});

disconnectBtn.addEventListener("click", async () => {
  await chrome.storage.local.remove("authToken");
  refreshStatus();
});

refreshStatus();
