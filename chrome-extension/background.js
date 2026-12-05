// Background service worker (Chrome MV3) — orchestrates offscreen tab audio capture and handoff to aisongchecker.me

async function ensureOffscreen() {
  const existing = await chrome.offscreen.hasDocument();
  if (!existing) {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["USER_MEDIA"],
      justification: "Record 8 seconds of clean digital playback from the active browser tab for local AI audio forensics.",
    });
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "START_CAPTURE") {
    (async () => {
      try {
        await ensureOffscreen();
        chrome.runtime.sendMessage({
          type: "OFFSCREEN_RECORD",
          streamId: msg.streamId,
          tabTitle: msg.tabTitle || "browser-tab-audio",
          durationMs: msg.durationMs || 8000,
        });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (msg?.type === "CAPTURE_COMPLETE") {
    (async () => {
      try {
        await chrome.storage.local.set({
          aisc_pending_capture: {
            fileName: msg.fileName,
            wavBase64: msg.wavBase64,
            tabTitle: msg.tabTitle,
            capturedAt: Date.now(),
          },
        });
        await chrome.offscreen.closeDocument().catch(() => {});
        await chrome.tabs.create({ url: "https://aisongchecker.me/?source=chrome-extension" });
      } catch (err) {
        console.error("Handoff error:", err);
      }
    })();
    return false;
  }

  if (msg?.type === "CAPTURE_ERROR") {
    chrome.offscreen.closeDocument().catch(() => {});
    return false;
  }
});
