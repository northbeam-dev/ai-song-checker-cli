# AI Song Checker CLI & Audio Forensics Toolkit

[![Live Console](https://img.shields.io/badge/Live_Console-aisongchecker.me-FF4D2A?style=flat-square)](https://aisongchecker.me)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C58B?style=flat-square)](./LICENSE)

**Zero-dependency CLI & FastAPI microservice template** for inspecting AI-generated songs (Suno, Udio, ElevenLabs, AI vocals) via **2048-pt Hann FFT spectral forensics**, **14–22 kHz neural vocoder fakeprint scanning**, dynamic crest-factor analysis, stereo phase coherence, and container/C2PA tag inspection.

> **Prefer a visual mastering console?** Drop any MP3, WAV, FLAC, M4A, or OGG (zero signup, private in-browser decoding) at **[aisongchecker.me](https://aisongchecker.me)** for a live 0–22 kHz spectrogram, clickable timeline AI heatmap, and downloadable 1200×630 PNG forensic certificate.

---

## Why Glass-Box Audio Forensics?

Black-box AI song detectors return a bare percentage (`87% AI`) with zero acoustic evidence—leading to widespread false-positive rejections for genuine synthwave, electronic, and heavily mastered indie tracks.

This toolkit surfaces the underlying measurable signals so artists, playlist curators, and audio engineers can verify findings transparently:

| Acoustic Signal | Frequency / Domain | What It Catches |
|---|---|---|
| **Vocoder Spectral Fakeprints** | `14–22 kHz` FFT | Periodic comb peaks & sharp cutoff shelves left by neural audio upsamplers |
| **Spectral Shimmer Haze** | `4–12 kHz` Wiener Flatness | Glossy metallic noise haze common in Suno vocals & cymbals |
| **Dynamic Range Rigidity** | Peak-to-RMS Crest Factor (dB) | Hyper-uniform loudness envelopes across verse/chorus transitions |
| **Stereo Phase Coherence** | L/R Pearson Correlation | Artificial mid/side decorrelation from diffusion stereo decoders |
| **Container & C2PA Headers** | Binary Header / Trailer Scan | Unstripped Suno, Chirp, Udio, ElevenLabs, and C2PA provenance tags |

---

## Quick Start (Zero Dependencies)

Requires **Bun** or **Node.js 18+**. No `npm install` needed for WAV files:

```bash
git clone https://github.com/Alpha777778/ai-song-checker-cli.git
cd ai-song-checker-cli

# Generate two sample WAVs (synthetic vocoder vs organic acoustic) and test
bun scripts/generate-test-wavs.mjs
bun check-song.mjs samples/synthetic-demo.wav
bun check-song.mjs samples/acoustic-demo.wav

# Output structured JSON for CI or curator pipelines
bun check-song.mjs samples/synthetic-demo.wav --json
```

---

## Upgrading to Full Neural Ensembles (SONICS SpecTTTra + Fakeprint ONNX)

For high-volume playlist screening or label ingestion pipelines, see [`ml-service/server.py`](./ml-service/server.py) for a FastAPI microservice template designed to pair lightweight **Spectral Fakeprint ONNX (`lofcz/ai-music-detector`)** with **SONICS SpecTTTra (`awsaf49/sonics`)**.

---

## Interactive Web Checkers & Audio Forensics Guides

- **[Free AI Song Checker Console](https://aisongchecker.me/)** — Interactive vinyl deck, 0–22 kHz FFT spectrogram, timeline heatmap & PNG certificate
- **[Suno AI Detector](https://aisongchecker.me/suno-ai-detector)** — Suno v3.5 / v4 / v4.5 vocoder & shimmer forensics
- **[Udio AI Detector](https://aisongchecker.me/udio-ai-detector)** — Periodic spectral grid & extension-seam inspection
- **[AI Vocal Detector](https://aisongchecker.me/ai-vocal-detector)** — 4–12 kHz singing-voice & hybrid-stem detection
- **[Why Human Songs Get Flagged as AI](https://aisongchecker.me/guides/why-human-songs-get-flagged-as-ai)** — Synthwave, MIDI quantization & 128 kbps MP3 false-positive guide
- **[How to Tell If a Song Is AI-Generated](https://aisongchecker.me/guides/how-to-tell-if-a-song-is-ai)** — 7 practical listening & spectrogram clues
- **[Best Free AI Song Checkers (2026 Comparison)](https://aisongchecker.me/compare/best-free-ai-song-checkers)** — Honest comparison of aisongchecker.me, SubmitHub, IRCAM Amplify, Hive Moderation & ACRCloud

## Honest Limitations

No automated detector is 100% infallible. Low-bitrate `128 kbps` MP3 files strip frequencies above `16 kHz`, and aggressively brickwalled electronic genres (synthwave, EDM, drum machines) naturally exhibit low crest factors. Always test lossless WAV/FLAC masters when accuracy is critical and verify flagged timestamps with your ears.

## License

MIT — built by the [AI Song Checker](https://aisongchecker.me) Audio Forensics Lab.
