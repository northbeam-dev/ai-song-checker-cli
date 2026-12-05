#!/usr/bin/env node
/**
 * ai-song-checker-cli — Zero-dependency WAV audio forensics & AI music artifact scanner
 * Live visual spectrogram & interactive console: https://aisongchecker.me
 *
 * Usage:
 *   bun check-song.mjs path/to/track.wav
 *   node check-song.mjs path/to/track.wav --json
 */

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename } from "node:path";

const FFT_SIZE = 2048;
const HANN = new Float64Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  HANN[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
}

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

function fftMagnitude(frame) {
  const n = FFT_SIZE;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = (frame[i] || 0) * HANN[i];

  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const t = re[i];
      re[i] = re[j];
      re[j] = t;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = (-2 * Math.PI) / len;
    const wCos = Math.cos(ang);
    const wSin = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cRe = 1;
      let cIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * cRe - im[i + j + half] * cIm;
        const vIm = re[i + j + half] * cIm + im[i + j + half] * cRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextRe = cRe * wCos - cIm * wSin;
        cIm = cRe * wSin + cIm * wCos;
        cRe = nextRe;
      }
    }
  }

  const mag = new Float64Array(n >> 1);
  const scale = 2 / n;
  for (let i = 0; i < mag.length; i++) mag[i] = Math.hypot(re[i], im[i]) * scale;
  return mag;
}

function parseWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Only uncompressed PCM WAV files are supported directly by the zero-dependency CLI. For MP3/FLAC/M4A/OGG, use https://aisongchecker.me");
  }
  let offset = 12;
  let channels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataLen = 0;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString("ascii", offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === "fmt ") {
      channels = buf.readUInt16LE(offset + 10);
      sampleRate = buf.readUInt32LE(offset + 12);
      bitsPerSample = buf.readUInt16LE(offset + 22);
    } else if (chunkId === "data") {
      dataStart = offset + 8;
      dataLen = Math.min(chunkSize, buf.length - dataStart);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  if (dataStart < 0) throw new Error("WAV data chunk not found.");

  const bytesPerSample = bitsPerSample / 8;
  const totalFrames = Math.floor(dataLen / (channels * bytesPerSample));
  const left = new Float32Array(totalFrames);
  const right = channels >= 2 ? new Float32Array(totalFrames) : null;
  const mono = new Float32Array(totalFrames);

  let pos = dataStart;
  for (let i = 0; i < totalFrames; i++) {
    let l = 0;
    let r = 0;
    if (bitsPerSample === 16) {
      l = buf.readInt16LE(pos) / 32768;
      r = channels >= 2 ? buf.readInt16LE(pos + 2) / 32768 : l;
    } else if (bitsPerSample === 24) {
      const read24 = (p) => {
        const val = buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16);
        return (val & 0x800000 ? val | ~0xffffff : val) / 8388608;
      };
      l = read24(pos);
      r = channels >= 2 ? read24(pos + 3) : l;
    } else if (bitsPerSample === 32) {
      l = buf.readFloatLE(pos);
      r = channels >= 2 ? buf.readFloatLE(pos + 4) : l;
    } else {
      throw new Error(`Unsupported WAV bit depth: ${bitsPerSample}`);
    }
    left[i] = l;
    if (right) right[i] = r;
    mono[i] = 0.5 * (l + r);
    pos += channels * bytesPerSample;
  }

  return { channels, sampleRate, bitsPerSample, durationSec: totalFrames / sampleRate, left, right, mono };
}

function inspectMetadata(buf) {
  const head = buf.subarray(0, Math.min(buf.length, 65536)).toString("latin1");
  const tail = buf.length > 65536 ? buf.subarray(Math.max(0, buf.length - 16384)).toString("latin1") : "";
  const lower = `${head} ${tail}`.toLowerCase();
  const tags = [];
  let suspectedGenerator = null;

  for (const [key, label, gen] of [
    ["suno", "Suno AI tag", "Suno AI"],
    ["chirp-v", "Suno Chirp tag", "Suno AI"],
    ["udio", "Udio tag", "Udio"],
    ["elevenlabs", "ElevenLabs tag", "ElevenLabs Music"],
    ["riffusion", "Riffusion tag", "Riffusion"],
    ["c2pa", "C2PA Content Credentials", null],
    ["lavf", "FFmpeg/Lavf encoder", null],
  ]) {
    if (lower.includes(key)) {
      tags.push(label);
      if (gen && !suspectedGenerator) suspectedGenerator = gen;
    }
  }
  return { detectedTags: [...new Set(tags)], suspectedGenerator };
}

function analyzeTrack(filePath) {
  const buf = readFileSync(filePath);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const metadata = inspectMetadata(buf);
  const wav = parseWav(buf);

  const framesCount = 80;
  const binHz = wav.sampleRate / FFT_SIZE;
  const bin4k = Math.min(FFT_SIZE / 2 - 1, Math.floor(4000 / binHz));
  const bin12k = Math.min(FFT_SIZE / 2 - 1, Math.floor(12000 / binHz));
  const bin14k = Math.min(FFT_SIZE / 2 - 1, Math.floor(14000 / binHz));
  const bin16k = Math.min(FFT_SIZE / 2 - 1, Math.floor(16000 / binHz));
  const bin20k = Math.min(FFT_SIZE / 2 - 1, Math.floor(20000 / binHz));
  const maxStart = Math.max(0, wav.mono.length - FFT_SIZE);

  const cutoffs = [];
  const combs = [];
  const flatnesses = [];
  const crests = [];
  const rmss = [];

  for (let f = 0; f < framesCount; f++) {
    const start = Math.floor((f / Math.max(1, framesCount - 1)) * maxStart);
    const slice = wav.mono.subarray(start, start + FFT_SIZE);

    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < slice.length; i++) {
      sumSq += slice[i] * slice[i];
      const a = Math.abs(slice[i]);
      if (a > peak) peak = a;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, slice.length));
    rmss.push(rms);
    crests.push(rms > 1e-5 ? 20 * Math.log10(peak / rms) : 12);

    const mag = fftMagnitude(slice);
    let midHi = 1e-7;
    for (let k = bin12k; k < bin16k; k++) midHi += mag[k];
    midHi /= Math.max(1, bin16k - bin12k);

    let ultraHi = 1e-7;
    for (let k = bin16k; k < bin20k; k++) ultraHi += mag[k];
    ultraHi /= Math.max(1, bin20k - bin16k);
    cutoffs.push(ultraHi / (midHi + 1e-7));

    const upperLen = Math.max(4, bin20k - bin14k);
    let upperMean = 0;
    for (let k = bin14k; k < bin20k; k++) upperMean += mag[k];
    upperMean /= upperLen;
    let spikes = 0;
    for (let k = bin14k + 1; k < bin20k - 1; k++) {
      if (mag[k] > upperMean * 2.4 && mag[k] > mag[k - 1] * 1.35 && mag[k] > mag[k + 1] * 1.35) spikes++;
    }
    combs.push(clamp((spikes / Math.max(1, upperLen / 12)) * 100));

    let logSum = 0;
    let linSum = 0;
    const hazeCount = Math.max(1, bin12k - bin4k);
    for (let k = bin4k; k < bin12k; k++) {
      const val = mag[k] + 1e-7;
      logSum += Math.log(val);
      linSum += val;
    }
    flatnesses.push(Math.exp(logSum / hazeCount) / (linSum / hazeCount + 1e-7));
  }

  let stereoCorr = 1;
  if (wav.right) {
    let dot = 0, lSq = 0, rSq = 0;
    const stride = Math.max(1, Math.floor(wav.left.length / 44100));
    for (let i = 0; i < wav.left.length; i += stride) {
      dot += wav.left[i] * wav.right[i];
      lSq += wav.left[i] * wav.left[i];
      rSq += wav.right[i] * wav.right[i];
    }
    stereoCorr = dot / (Math.sqrt(lSq * rSq) + 1e-7);
  }

  const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const std = (a, m) => Math.sqrt(a.reduce((acc, v) => acc + (v - m) ** 2, 0) / Math.max(1, a.length));

  const meanHf = avg(cutoffs);
  const meanComb = avg(combs);
  const meanFlat = avg(flatnesses);
  const meanCrest = avg(crests);
  const rmsMean = avg(rmss);
  const rmsCv = std(rmss, rmsMean) / (rmsMean + 1e-5);

  const cutoffScore = meanHf < 0.08 ? 82 : meanHf < 0.18 ? 60 : meanHf < 0.35 ? 36 : 16;
  const vocoderScore = Math.round(clamp(meanComb * 0.58 + cutoffScore * 0.42));
  const dynamicScore = Math.round(
    clamp(clamp(((13.5 - meanCrest) / 8.5) * 100) * 0.55 + clamp(((0.48 - rmsCv) / 0.42) * 100) * 0.45)
  );
  const stereoScore = Math.round(
    wav.right ? (stereoCorr > 0.985 ? 64 : stereoCorr < 0.22 ? 76 : stereoCorr < 0.45 ? 48 : 22) : 52
  );
  const flatStd = std(flatnesses, meanFlat);
  const hazeScore = Math.round(
    clamp(clamp(((meanFlat - 0.14) / 0.34) * 100) * 0.62 + clamp(((0.09 - flatStd) / 0.08) * 100) * 0.38)
  );

  let aiProb = vocoderScore * 0.38 + hazeScore * 0.28 + dynamicScore * 0.22 + stereoScore * 0.12;
  if (metadata.suspectedGenerator) aiProb = clamp(Math.max(aiProb, 84) + 7, 0, 99);
  aiProb = Math.round(clamp(aiProb, 2, 99));

  const verdict = aiProb >= 68 ? "Likely AI-Generated" : aiProb >= 40 ? "Hybrid / AI-Assisted" : "Likely Human-Made";

  return {
    file: basename(filePath),
    sha256,
    specs: {
      sampleRate: wav.sampleRate,
      channels: wav.channels,
      bitsPerSample: wav.bitsPerSample,
      durationSec: Number(wav.durationSec.toFixed(2)),
    },
    aiProbability: aiProb,
    verdict,
    suspectedGenerator: metadata.suspectedGenerator,
    metadataTags: metadata.detectedTags,
    metrics: {
      vocoderArtifacts14to22kHz: vocoderScore,
      spectralHaze4to12kHz: hazeScore,
      dynamicRigidity: dynamicScore,
      stereoPhaseAnomaly: stereoScore,
      crestFactorDb: Number(meanCrest.toFixed(1)),
      highFreqRatio: Number(meanHf.toFixed(3)),
      stereoCorrelation: Number(stereoCorr.toFixed(2)),
    },
    visualConsole: "https://aisongchecker.me",
  };
}

const args = process.argv.slice(2);
const jsonFlag = args.includes("--json");
const target = args.find((a) => !a.startsWith("-"));

if (!target) {
  console.log("Usage: bun check-song.mjs <track.wav> [--json]");
  console.log("Interactive MP3/WAV/FLAC spectrogram console: https://aisongchecker.me");
  process.exit(0);
}

const report = analyzeTrack(target);
if (jsonFlag) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`\n🎵 AI Song Checker CLI — ${report.file}`);
  console.log(`   Specs   : ${(report.specs.sampleRate / 1000).toFixed(1)} kHz · ${report.specs.channels}ch · ${report.specs.durationSec}s`);
  console.log(`   Verdict : ${report.verdict} (${report.aiProbability}% AI likelihood)`);
  if (report.suspectedGenerator) console.log(`   Tag Hint: ${report.suspectedGenerator}`);
  console.log(`   SHA-256 : ${report.sha256.slice(0, 20)}…`);
  console.log(`   Meters  : Vocoder ${report.metrics.vocoderArtifacts14to22kHz}/100 | Haze ${report.metrics.spectralHaze4to12kHz}/100 | Dynamics ${report.metrics.dynamicRigidity}/100 (Crest ${report.metrics.crestFactorDb} dB) | Stereo ${report.metrics.stereoPhaseAnomaly}/100`);
  console.log(`\n→ Inspect full 0–22 kHz FFT spectrogram & timeline heatmap: https://aisongchecker.me\n`);
}
