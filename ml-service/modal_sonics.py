"""
Serverless SONICS SpecTTTra Neural AI-Music Detector on Modal ($0/mo when idle)
===============================================================================
Uses MIT-licensed `awsaf49/sonics-spectttra-gamma-5s` (ICLR 2025 SONICS) on
Modal Serverless CPU (2 cores, 2 GB RAM, ~500 ms warm latency, $0/mo idle) with
weights baked into the container image for fast cold starts.

Deploy:
    modal secret create aisc-ml-secret ML_INFERENCE_TOKEN=<your-secret>
    modal deploy modal_sonics.py
"""

import io
import os
import modal

MODEL_ID = os.environ.get("SONICS_MODEL_ID", "awsaf49/sonics-spectttra-gamma-5s")
SAMPLE_RATE = 16000
WINDOW_SAMPLES = 80000  # 5.0 seconds @ 16 kHz


def _bake_model_weights():
    from sonics import HFAudioClassifier

    HFAudioClassifier.from_pretrained(MODEL_ID)


image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("git", "ffmpeg", "libsndfile1")
    .pip_install(
        "torch==2.4.1",
        "torchaudio==2.4.1",
        "soundfile",
        "numpy",
        "timm",
        "huggingface_hub",
        "fastapi[standard]",
        "python-multipart",
        "git+https://github.com/awsaf49/sonics.git",
    )
    .run_function(_bake_model_weights)
)

app = modal.App("aisc-sonics", image=image)


@app.cls(
    cpu=2.0,
    memory=2048,
    scaledown_window=60,
    secrets=[modal.Secret.from_name("aisc-ml-secret")],
)
class SonicsInference:
    @modal.enter()
    def load_model(self):
        import torch
        from sonics import HFAudioClassifier

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = HFAudioClassifier.from_pretrained(MODEL_ID).to(self.device)
        self.model.eval()

    @modal.asgi_app()
    def infer(self):
        import numpy as np
        import soundfile as sf
        import torch
        import torchaudio
        from fastapi import FastAPI, HTTPException, Request

        web = FastAPI()

        @web.post("/")
        async def predict(request: Request):
            expected = os.environ.get("ML_INFERENCE_TOKEN", "")
            auth = request.headers.get("authorization", "")
            if expected and auth != f"Bearer {expected}":
                raise HTTPException(status_code=401, detail="Unauthorized")

            form = await request.form()
            upload = form.get("file")
            if upload is None:
                raise HTTPException(status_code=400, detail="Missing 'file' WAV upload")

            raw = await upload.read()
            audio, sr = sf.read(io.BytesIO(raw), dtype="float32")
            if audio.ndim > 1:
                audio = audio.mean(axis=1)

            wav = torch.tensor(audio, dtype=torch.float32)
            if sr != SAMPLE_RATE:
                wav = torchaudio.functional.resample(wav.unsqueeze(0), sr, SAMPLE_RATE).squeeze(0)

            # Build up to 3 overlapping 5-second windows from the clip (exact 80,000 samples each)
            n = wav.numel()
            windows = []
            if n <= WINDOW_SAMPLES:
                padded = torch.zeros(WINDOW_SAMPLES, dtype=torch.float32)
                padded[:n] = wav
                windows.append(padded)
            else:
                starts = sorted(set([0, max(0, (n - WINDOW_SAMPLES) // 2), n - WINDOW_SAMPLES]))
                for s in starts:
                    windows.append(wav[s : s + WINDOW_SAMPLES])

            batch = []
            for w in windows:
                peak = float(w.abs().max().item())
                if peak > 1e-6:
                    w = w / peak
                batch.append(w)

            x = torch.stack(batch, dim=0).to(self.device)
            with torch.no_grad():
                logits = self.model(x)
                probs = torch.sigmoid(logits).reshape(-1).detach().cpu().numpy()

            mean_prob = float(np.mean(probs))
            return {
                "ai_probability": int(round(max(0.0, min(1.0, mean_prob)) * 100)),
                "window_scores": [int(round(float(p) * 100)) for p in probs],
                "model_label": "SONICS SpecTTTra-gamma-5s (ICLR 2025)",
            }

        return web
