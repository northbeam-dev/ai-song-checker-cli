// Content script on https://aisongchecker.me/* — delivers captured WAV audio into the live web console
(async () => {
  try {
    const data = await chrome.storage.local.get("aisc_pending_capture");
    const cap = data?.aisc_pending_capture;
    if (!cap || !cap.wavBase64) return;
    // Only consume captures made within the last 2 minutes
    if (Date.now() - (cap.capturedAt || 0) > 120_000) {
      await chrome.storage.local.remove("aisc_pending_capture");
      return;
    }
    await chrome.storage.local.remove("aisc_pending_capture");

    // Wait briefly for React console mount, then post handoff payload
    setTimeout(() => {
      window.postMessage(
        {
          type: "AISC_EXT_AUDIO",
          fileName: cap.fileName || "chrome-tab-capture.wav",
          wavBase64: cap.wavBase64,
          tabTitle: cap.tabTitle || "",
        },
        window.location.origin
      );
    }, 350);
  } catch {
    /* ignore */
  }
})();
