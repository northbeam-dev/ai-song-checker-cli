const btn = document.getElementById("captureBtn");
const statusEl = document.getElementById("status");

btn.addEventListener("click", async () => {
  btn.disabled = true;
  statusEl.textContent = "Starting lossless tab capture…";

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) throw new Error("No active tab found.");
    if (tab.url && (tab.url.startsWith("chrome://") || tab.url.startsWith("edge://"))) {
      throw new Error("Open Spotify Web, YouTube, or TikTok first.");
    }

    const streamId = await new Promise((resolve, reject) => {
      chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }, (id) => {
        if (chrome.runtime.lastError || !id) {
          reject(new Error(chrome.runtime.lastError?.message || "Tab capture permission failed."));
        } else {
          resolve(id);
        }
      });
    });

    const resp = await chrome.runtime.sendMessage({
      type: "START_CAPTURE",
      streamId,
      tabTitle: tab.title || "tab-audio",
      durationMs: 8000,
    });
    if (!resp?.ok) throw new Error(resp?.error || "Could not start recorder.");

    let remain = 8;
    statusEl.textContent = `Recording clean tab audio… ${remain}s`;
    const timer = setInterval(() => {
      remain -= 1;
      if (remain > 0) {
        statusEl.textContent = `Recording clean tab audio… ${remain}s`;
      } else {
        clearInterval(timer);
        statusEl.textContent = "Opening live 22 kHz spectrogram…";
      }
    }, 1000);
  } catch (err) {
    statusEl.style.color = "#ff6b4a";
    statusEl.textContent = String(err?.message || err);
    btn.disabled = false;
  }
});
