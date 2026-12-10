# AI Song Checker CLI & Audio Forensics Toolkit (v1.2)

[![Live Web Console](https://img.shields.io/badge/Live_Console-aisongchecker.me-FF4D2A?style=flat-square)](https://aisongchecker.me/?utm_source=github&utm_medium=readme_badge)
[![Neural Engine](https://img.shields.io/badge/Neural-SONICS_SpecTTTra_ICLR_2025-6366F1?style=flat-square)](https://aisongchecker.me/compare/sonics-spectttra-vs-pure-dsp-detectors?utm_source=github&utm_medium=readme_badge)
[![2026 Benchmark](https://img.shields.io/badge/2026_Benchmark-8%2F8_PASS-22C58B?style=flat-square)](https://aisongchecker.me/benchmark/2026-ai-music-detector-benchmark?utm_source=github&utm_medium=readme_badge)
[![Zero Dependencies](https://img.shields.io/badge/CLI-Zero_Dependencies-0f172a?style=flat-square)](./check-song.mjs)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C58B?style=flat-square)](./LICENSE)

**Inspect Suno, Udio, ElevenLabs, Riffusion, and AI vocal tracks with transparent 22 kHz FFT forensics & binary C2PA/ID3/DAW metadata parsing — zero-point DSP parity with [aisongchecker.me](https://aisongchecker.me/?utm_source=github&utm_medium=intro).**

```bash
# Run the 8-case calibration benchmark or inspect any local WAV file
node benchmark/run-benchmark.mjs
node check-song.mjs ./track.wav --json
```

### Local DSP CLI vs. Live Web Mastering Console ([aisongchecker.me](https://aisongchecker.me/?utm_source=github&utm_medium=compare))

| Feature | Open-Source CLI (`check-song.mjs`) | [Web Console Free](https://aisongchecker.me/?utm_source=github&utm_medium=compare) (2/day, No Signup) | [Quick/Creator Packs ($4.99–$6.99) & Pro](https://aisongchecker.me/pricing?utm_source=github&utm_medium=compare) |
|---|---|---|---|
| 22 kHz FFT vocoder comb & dynamic-range (PLR/LRA) DSP | ✅ WAV local | ✅ MP3/WAV/FLAC/M4A/OGG (in-browser) | ✅ Full precision |
| Binary C2PA / ID3 / RIFF / DAW provenance parser | ✅ Local | ✅ Instant UI tree | ✅ Included |
| **SONICS SpecTTTra neural spectrogram fusion** | Self-host Modal script | ✅ Live hybrid verdict | ✅ Priority queue (no 35s wait) |
| Direct **Suno & Udio share URL** + **8s Browser Tab Audio Capture** (zero MP3 downloader needed, [YouTube guide](https://aisongchecker.me/youtube-ai-music-detector)) | — | ✅ Built-in | ✅ Batch up to 50 + CSV |
| Clickable per-second AI heatmap + Vocal/Instrumental split | — | — | ✅ Unlocked + `/r/` PDF proof |
| **EU AI Act Art. 50** (2026-08-02) audio + C2PA screening *(due diligence only)* | — | ✅ [Free Screening](https://aisongchecker.me/eu-ai-act-music-compliance-checker?utm_source=github&utm_medium=compare) | ✅ Batch CSV + PDF record |

> **Honest Accuracy & False-Positive Boundary:** No acoustic AI music detector is 100% infallible. Heavy 128 kbps MP3/AAC transcoding, aggressive brickwall mastering, or purely synthetic synthwave/electronic tracks can overlap with neural vocoder traits. Always combine spectral evidence with C2PA/DAW provenance instead of relying on a single blind score.

> **Prefer zero setup in your browser (private local audio decoding, no login)?**
> 👉 **[Launch Live 22 kHz FFT Console →](https://aisongchecker.me/?autorun=1&utm_source=github&utm_medium=hero_cta)** · **[8s Browser Tab Capture (YouTube/Suno) →](https://aisongchecker.me/youtube-ai-music-detector?utm_source=github&utm_medium=hero_cta)** · **[One-Time Packs ($4.99 / $6.99, Never Expire) & Pro ($12/mo) →](https://aisongchecker.me/pricing?utm_source=github&utm_medium=hero_cta)** · **[v2.0 Changelog →](https://aisongchecker.me/changelog)**

---

## What's Calibrated in Engine v1.1

Engine `v1.1` eliminates the most common false-positive traps in acoustic AI music detectors:

| Acoustic Signal | v1.1 Calibrated Method | False-Positive Guard |
|---|---|---|
| **Vocoder Fakeprints (`14–22 kHz`)** | Time-averaged active-frame spectrum + local-baseline (`[k-6..k+6]` excl. `k±1`) stationary comb scan | Nyquist `<18.5 kHz` neutral hold + lossy MP3/AAC cutoff cap (`<= 45` when no stationary comb) |
| **Spectral Shimmer (`4–12 kHz`)** | Power-spectrum Wiener flatness (`\|X\|²`) + energy gate (`-38 dB` to `-18 dB`) | Quiet acoustic instruments & room noise floor no longer spike shimmer haze |
| **Macro Dynamics** | 400ms macro-block Peak-to-Loudness Ratio (`PLR`), Loudness Range (`LRA = P90 - P10`) & ceiling % | Decaying single acoustic notes no longer trigger brickwall false alarms |
| **Stereo Phase Coherence** | Full-band L/R correlation + 1st-order difference high-frequency (`dL/dR`) decorrelation | Mono and dual-mono single-mic studio recordings stay neutral (`18/100`) |
| **Binary Metadata & C2PA** | Strict word-boundary generator matching + DAW recognition + `RIFF/jumb` C2PA detection | `FL Studio`, `PreSonus Studio One`, and `Adobe Audition` never falsely trigger `Udio` |

---

## Quick Start (Zero Dependencies)

Requires **Node.js 18+** or **Bun**. No `npm install` needed:

```bash
git clone https://github.com/northbeam-dev/ai-song-checker-cli.git
cd ai-song-checker-cli

# Run the reproducible 8-fixture 2026 DSP calibration benchmark
node benchmark/run-benchmark.mjs

# Scan any local WAV track (human-readable or JSON)
node check-song.mjs path/to/track.wav
node check-song.mjs path/to/track.wav --json
```

---

## Reproducible 2026 Stress-Test Results (`v1.1.0`)

Measured transparently via `node benchmark/run-benchmark.mjs` ([`benchmark/results-2026-12.json`](./benchmark/results-2026-12.json)) — full writeup at **[aisongchecker.me/benchmark/2026-ai-music-detector-benchmark](https://aisongchecker.me/benchmark/2026-ai-music-detector-benchmark)**:

| # | Deterministic Fixture | Mode | v1.1 Score | Verdict | Assertion |
|---|---|---|---:|---|---|
| 01 | `01-acoustic-quiet-guitar.wav` (`FL Studio / Audition`) | WAV 44.1k | **7%** | Likely Human-Made | PASS (`<= 25%`, 0 Udio match) |
| 02 | `02-suno-vocoder-shimmer.wav` (untagged comb + haze) | WAV 44.1k | **76%** | Likely AI-Generated | PASS (`>= 72%`) |
| 03 | `03-suno-tagged-export.wav` (`Suno AI v4.5 Chirp-v4`) | WAV 44.1k | **91%** | Likely AI-Generated | PASS (`>= 88%`) |
| 04 | `04-hybrid-live-plus-ai-chorus.wav` (50% live / 50% AI) | WAV 44.1k | **54%** | Hybrid / AI-Assisted | PASS (`38–66%`) |
| 05 | `05-human-edm-mp3-cutoff.wav` (`Ableton Live / LAME`) | MP3 cal. | **24%** | Likely Human-Made | PASS (`<= 48%`, Vocoder capped) |
| 06 | `06-mono-vocal-22khz-mic.wav` (`PreSonus Studio One`) | WAV 22k Mono | **28%** | Likely Human-Made | PASS (`<= 30%`, Nyquist/Mono guard) |
| 07 | `07-c2pa-jumbf-manifest.wav` (`RIFF/jumb` C2PA) | WAV C2PA | **Detected** | C2PA Verified | PASS (`hasC2pa: true`) |
| 08 | `08-sub-1s-silence.wav` (`0.4s` silence) | WAV 44.1k | **15%** | Insufficient Audio | PASS (`<= 20%`) |

---

## Interactive Web Checkers & Forensics Guides (14 Languages)

- **[Free AI Song Checker Console](https://aisongchecker.me/)** — Live vinyl deck, SONICS SpecTTTra neural + 22 kHz FFT 5-channel fusion, timeline heatmap & `/r/` proof links
- **[Fake FLAC & True Bitrate Checker](https://aisongchecker.me/fake-flac-checker)** — Detect upscaled 128k/320k MP3s disguised as lossless FLAC/WAV via 2048-pt Hann FFT cutoff scan
- **[Audio Metadata & C2PA Viewer](https://aisongchecker.me/audio-metadata-viewer)** · **[C2PA Audio Checker](https://aisongchecker.me/c2pa-audio-checker)** — Browser-local ID3v2, RIFF INFO, FLAC Vorbis, MP4 & C2PA JUMBF inspector
- **[Batch AI Music Detector](https://aisongchecker.me/batch-ai-music-detector)** — Screen up to 5 tracks free (50 tracks on [Curator Pro](https://aisongchecker.me/pricing)) locally + CSV export
- **[Suno AI Detector](https://aisongchecker.me/suno-ai-detector)** · **[Udio](https://aisongchecker.me/udio-ai-detector)** · **[Mureka](https://aisongchecker.me/mureka-ai-music-detector)** · **[Riffusion](https://aisongchecker.me/riffusion-ai-music-detector)** · **[Spotify](https://aisongchecker.me/spotify-ai-song-checker)** · **[YouTube](https://aisongchecker.me/youtube-ai-music-detector)** · **[SoundCloud](https://aisongchecker.me/soundcloud-ai-music-detector)** · **[Apple Music](https://aisongchecker.me/apple-music-ai-detector)**
- **[2026 Reproducible Audio Forensics Benchmark](https://aisongchecker.me/benchmark/2026-ai-music-detector-benchmark)**
- **[SONICS SpecTTTra vs. Pure DSP](https://aisongchecker.me/compare/sonics-spectttra-vs-pure-dsp-detectors)** · **[Hive vs. aisongchecker.me](https://aisongchecker.me/compare/hive-ai-music-detector-vs-aisongchecker)** · **[How to Spot Fake FLAC](https://aisongchecker.me/guides/how-to-spot-fake-flac-upscaled-mp3)**

## Serverless Neural Ensemble (`ml-service/modal_sonics.py`)

Production deployment script powering **[aisongchecker.me](https://aisongchecker.me)**'s live neural channel:
- Runs MIT-licensed **`awsaf49/sonics-spectttra-gamma-5s`** (ICLR 2025 SONICS) on **Modal Serverless CPU** (`$0/mo` idle, ~500 ms warm latency, weights baked into container image).
- Evaluates up to 3 overlapping 5-second windows at 16 kHz and returns calibrated neural AI probabilities fused with our DSP v1.1 engine (`80%` neural on lossy MP3/AAC, `65%` neural on lossless WAV/FLAC).
- See [`ml-service/modal_sonics.py`](./ml-service/modal_sonics.py) for one-command Modal deployment, or [`ml-service/server.py`](./ml-service/server.py) for a self-hosted FastAPI microservice.

## License

MIT — built by the [AI Song Checker](https://aisongchecker.me) Audio Forensics Lab.
