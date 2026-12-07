# AI Song Checker CLI & Audio Forensics Toolkit (v1.1)

[![Live Console](https://img.shields.io/badge/Live_Console-aisongchecker.me-FF4D2A?style=flat-square)](https://aisongchecker.me)
[![Benchmark](https://img.shields.io/badge/2026_Benchmark-8%2F8_PASS-22C58B?style=flat-square)](https://aisongchecker.me/benchmark/2026-ai-music-detector-benchmark)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C58B?style=flat-square)](./LICENSE)

**Zero-dependency CLI, reproducible DSP benchmark suite, and FastAPI neural microservice template** for inspecting AI-generated songs (Suno, Udio, ElevenLabs, Riffusion, Mureka, AI vocals) with **exact 0-point parity** against the browser-local engine at **[aisongchecker.me](https://aisongchecker.me)**.

> **Want the full visual mastering console?** Drop up to 5 MP3, WAV, FLAC, M4A, or OGG files (zero signup, private in-browser decoding) at **[aisongchecker.me](https://aisongchecker.me)** for a live 0–22 kHz FFT spectrogram, 5-track batch CSV export, client-side C2PA/ID3/RIFF binary inspector, shareable `/r/` proof links, and 1200×630 PNG forensic certificates.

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

## Interactive Web Checkers & Forensics Guides

- **[Free AI Song Checker Console](https://aisongchecker.me/)** — Live vinyl deck, 0–22 kHz FFT spectrogram, timeline heatmap & `/r/` proof links
- **[Batch AI Music Detector](https://aisongchecker.me/batch-ai-music-detector)** — Screen up to 5 tracks at once locally + CSV export
- **[C2PA Audio Checker](https://aisongchecker.me/c2pa-audio-checker)** — Browser-local ID3v2, RIFF INFO, FLAC Vorbis, MP4 & C2PA JUMBF inspector
- **[Suno AI Detector](https://aisongchecker.me/suno-ai-detector)** · **[Udio AI Detector](https://aisongchecker.me/udio-ai-detector)** · **[AI Vocal Detector](https://aisongchecker.me/ai-vocal-detector)** · **[Spotify AI Song Checker](https://aisongchecker.me/spotify-ai-song-checker)**
- **[2026 Reproducible Audio Forensics Benchmark](https://aisongchecker.me/benchmark/2026-ai-music-detector-benchmark)**
- **[Why Human Songs Get Flagged as AI](https://aisongchecker.me/guides/why-human-songs-get-flagged-as-ai)** · **[ACRCloud vs. SubmitHub vs. aisongchecker.me](https://aisongchecker.me/compare/acrcloud-vs-submithub-vs-aisongchecker)**

## Upgrading to Neural Ensembles (SONICS SpecTTTra + Fakeprint ONNX)

See [`ml-service/server.py`](./ml-service/server.py) for a FastAPI microservice template pairing **Spectral Fakeprint ONNX (`lofcz/ai-music-detector`)** with **SONICS SpecTTTra (`awsaf49/sonics`)**.

## License

MIT — built by the [AI Song Checker](https://aisongchecker.me) Audio Forensics Lab.
