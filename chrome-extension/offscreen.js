// Offscreen MV3 document: captures clean stereo PCM from tabCapture stream without muting playback,
// encodes a lossless 16-bit WAV, and hands it back to background.js.

function encodeStereoWavBase64(leftChunks, rightChunks, totalLength, sampleRate) {
  const dataBytes = totalLength * 4; // 2 channels * 16-bit
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  let pos = 44;
  for (let c = 0; c < leftChunks.length; c++) {
    const lArr = leftChunks[c];
    const rArr = rightChunks[c];
    for (let i = 0; i < lArr.length; i++) {
      const l = Math.max(-1, Math.min(1, lArr[i]));
      const r = Math.max(-1, Math.min(1, rArr[i]));
      view.setInt16(pos, l < 0 ? l * 0x8000 : l * 0x7fff, true);
      view.setInt16(pos + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
      pos += 4;
    }
  }

  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type !== "OFFSCREEN_RECORD") return;

  (async () => {
    let stream;
    let ctx;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          mandatory: {
            chromeMediaSource: "tab",
            chromeMediaSourceId: msg.streamId,
          },
        },
        video: false,
      });

      ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      // Route back to destination so user still hears the track while recording!
      source.connect(ctx.destination);

      const processor = ctx.createScriptProcessor(4096, 2, 2);
      const leftChunks = [];
      const rightChunks = [];
      let totalLength = 0;

      processor.onaudioprocess = (ev) => {
        const l = ev.inputBuffer.getChannelData(0);
        const r = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : l;
        leftChunks.push(new Float32Array(l));
        rightChunks.push(new Float32Array(r));
        totalLength += l.length;
      };

      source.connect(processor);
      processor.connect(ctx.destination);

      const durationMs = Math.min(12000, Math.max(4000, msg.durationMs || 8000));
      await new Promise((resolve) => setTimeout(resolve, durationMs));

      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      const sampleRate = ctx.sampleRate || 44100;
      await ctx.close();

      const safeTitle = String(msg.tabTitle || "tab-capture")
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "tab-capture";
      const fileName = `${safeTitle}-8s.wav`;
      const wavBase64 = encodeStereoWavBase64(leftChunks, rightChunks, totalLength, sampleRate);

      chrome.runtime.sendMessage({
        type: "CAPTURE_COMPLETE",
        fileName,
        wavBase64,
        tabTitle: msg.tabTitle || safeTitle,
      });
    } catch (err) {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (ctx) ctx.close().catch(() => {});
      chrome.runtime.sendMessage({
        type: "CAPTURE_ERROR",
        error: String(err?.message || err),
      });
    }
  })();
});
