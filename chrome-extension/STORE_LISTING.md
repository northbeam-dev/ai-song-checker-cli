# Chrome Web Store Submission Pack — AI Song Checker

- **Name**: AI Song Checker — 22kHz Tab Audio Forensics
- **Short Description (132 chars max)**: Capture 8s of clean tab audio on Spotify Web, YouTube, or TikTok and open live 22 kHz FFT AI music forensics on aisongchecker.me.
- **Category**: Productivity / Music & Audio
- **Homepage URL**: `https://aisongchecker.me/chrome-extension`
- **Privacy Policy URL**: `https://aisongchecker.me/privacy`
- **Permission Justifications**:
  - `activeTab` + `tabCapture`: Used strictly when the user clicks "Capture 8s Tab Audio" to capture 8 seconds of clean stereo PCM from the active music tab.
  - `offscreen`: Required by Chrome Manifest V3 to access `getUserMedia` for the `tabCapture` stream and keep playback audible while recording.
  - `storage`: Temporarily passes the 8-second WAV buffer from the extension to the newly opened `aisongchecker.me` tab and immediately deletes it on receipt.
