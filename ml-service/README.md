# SonicVerify Python Neural Inference Service

Optional scale-to-zero Python microservice for upgrading SonicVerify from in-browser DSP Forensics to full **SONICS SpecTTTra + Spectral Fakeprint ONNX** neural inference.

## Quick Local Run
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8080
```

## Connecting to Cloudflare Worker
Once deployed (Modal.com, Fly.io, Railway, or VPS), inject secrets via Wrangler (never commit secrets to Git):
```bash
bunx wrangler secret put ML_INFERENCE_URL
bunx wrangler secret put ML_INFERENCE_TOKEN
```
