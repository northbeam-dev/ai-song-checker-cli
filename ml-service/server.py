"""
SonicVerify Neural Ensemble Microservice (FastAPI)
Supports plugging in:
  1. lofcz/ai-music-detector (Spectral Fakeprint ONNX — fast CPU vocoder detector)
  2. awsaf49/sonics (SONICS SpecTTTra — deep spectrogram transformer for Suno/Udio)
  3. shoegazerstella/ai-music-detector (unified multi-window ensemble)

Run locally:
  pip install -r requirements.txt
  uvicorn server:app --host 0.0.0.0 --port 8080
"""

from __future__ import annotations

import hashlib
import io
import os
from typing import Any

import librosa
import numpy as np
from fastapi import FastAPI, File, Header, HTTPException, UploadFile

app = FastAPI(title="SonicVerify Neural Inference Service", version="1.0.0")
API_TOKEN = os.getenv("ML_INFERENCE_TOKEN", "")


def check_auth(authorization: str | None) -> None:
    if not API_TOKEN:
        return
    expected = f"Bearer {API_TOKEN}"
    if authorization != expected:
        raise HTTPException(status_code=401, detail="Invalid inference token")


def compute_fakeprint_features(y: np.ndarray, sr: int) -> dict[str, float]:
    """Extract high-frequency neural vocoder spectral fakeprint indicators."""
    stft = np.abs(librosa.stft(y, n_fft=2048, hop_length=512))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)

    band_12_16 = stft[(freqs >= 12000) & (freqs < 16000)]
    band_16_20 = stft[(freqs >= 16000) & (freqs <= 20000)]

    e_mid_hi = float(np.mean(band_12_16) + 1e-8) if band_12_16.size else 1e-8
    e_ultra = float(np.mean(band_16_20) + 1e-8) if band_16_20.size else 1e-8
    hf_ratio = e_ultra / e_mid_hi

    # Periodicity peak-to-mean ratio in upper spectrum (14k-20kHz)
    upper = stft[(freqs >= 14000) & (freqs <= 20000)]
    if upper.size:
        mean_profile = np.mean(upper, axis=1)
        comb_peaks = int(np.sum(mean_profile > np.mean(mean_profile) * 2.2))
        comb_score = min(100.0, (comb_peaks / max(1, len(mean_profile) / 14)) * 100.0)
    else:
        comb_score = 0.0

    # Crest factor (dB)
    rms = float(np.sqrt(np.mean(y**2)) + 1e-8)
    peak = float(np.max(np.abs(y)) + 1e-8)
    crest_db = float(20.0 * np.log10(peak / rms))

    return {
        "hf_ratio": round(hf_ratio, 4),
        "comb_score": round(comb_score, 2),
        "crest_db": round(crest_db, 2),
    }


@app.get("/health")
def health() -> dict[str, Any]:
    return {"ok": True, "service": "sonicverify-ml", "models": ["fakeprint-dsp", "sonics-ready"]}


@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    check_auth(authorization)
    raw = await file.read()
    if len(raw) > 50 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio file exceeds 50 MB limit")

    sha256 = hashlib.sha256(raw).hexdigest()
    try:
        # Keep native 44.1 kHz so 14-22 kHz neural vocoder artifacts stay intact
        y, sr = librosa.load(io.BytesIO(raw), sr=44100, mono=True, duration=120.0)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Audio decode error: {exc}") from exc

    features = compute_fakeprint_features(y, sr)

    # Hook point: if shoegazerstella/ai-music-detector or SONICS SpecTTTra is installed,
    # replace heuristic fusion below with real ONNX/PyTorch ensemble probability.
    cutoff_score = 82.0 if features["hf_ratio"] < 0.08 else 55.0 if features["hf_ratio"] < 0.2 else 18.0
    crest_score = max(0.0, min(100.0, ((13.5 - features["crest_db"]) / 8.5) * 100.0))
    ai_prob = round(min(99.0, max(1.0, features["comb_score"] * 0.45 + cutoff_score * 0.35 + crest_score * 0.20)), 1)

    return {
        "sha256": sha256,
        "duration_sec": round(len(y) / sr, 2),
        "sample_rate": sr,
        "ai_probability": ai_prob,
        "verdict": "likely_ai" if ai_prob >= 68 else "hybrid" if ai_prob >= 40 else "likely_human",
        "features": features,
    }
