#!/usr/bin/env node
/**
 * ai-song-checker-cli v1.1.0 — Zero-dependency WAV audio forensics & AI music artifact scanner
 * Calibrated for exact parity with the web engine at https://aisongchecker.me
 *
 * Usage:
 *   bun check-song.mjs path/to/track.wav
 *   node check-song.mjs path/to/track.wav --json
 */

import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename } from "node:path";

const FFT_SIZE = 2048;
const FRAMES_COUNT = 120;
const HANN = new Float32Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  HANN[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
}

const LOSSY_FORMATS = new Set(["MP3", "M4A", "AAC", "OGG", "OPUS", "WEBM"]);

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

function avg(arr) {
  if (arr.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}

function std(arr, mean) {
  if (arr.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - mean;
    s += d * d;
  }
  return Math.sqrt(s / arr.length);
}

function percentile(sortedAsc, p) {
  if (sortedAsc.length === 0) return 0;
  const idx = clamp(p, 0, 1) * (sortedAsc.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  return sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (idx - lo);
}

function fftMagnitude(frame) {
  const n = FFT_SIZE;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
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

  const mag = new Float32Array(n >> 1);
  const scale = 2 / n;
  for (let i = 0; i < mag.length; i++) mag[i] = Math.hypot(re[i], im[i]) * scale;
  return mag;
}

export function parseWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error(
      "Only uncompressed PCM WAV files are supported directly by the zero-dependency CLI. For MP3/FLAC/M4A/OGG, use https://aisongchecker.me"
    );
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
    if (chunkSize === 0 && chunkId !== "data") break;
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

  return {
    channels,
    sampleRate,
    bitsPerSample,
    durationSec: totalFrames / sampleRate,
    left,
    right,
    mono,
  };
}

const AI_SIGNATURE_RULES = [
  { pattern: /\bsuno(?:\.ai|\.com|\s+ai|\s+v\d|\s+chirp)?\b/i, label: "Suno AI tag", generator: "Suno AI" },
  { pattern: /\bchirp-v\d/i, label: "Suno Chirp engine tag", generator: "Suno AI" },
  { pattern: /(?<![a-z0-9])udio(?:\.com|\s+ai|\s+v\d)?(?![a-z0-9])/i, label: "Udio signature", generator: "Udio" },
  { pattern: /\belevenlabs(?:\s+music|\s+audio)?\b/i, label: "ElevenLabs Music tag", generator: "ElevenLabs Music" },
  { pattern: /\briffusion\b/i, label: "Riffusion signature", generator: "Riffusion" },
  { pattern: /\bmureka(?:\.ai|\s+ai)?\b/i, label: "Mureka AI tag", generator: "Mureka" },
  { pattern: /\bstable[\s_-]?audio\b/i, label: "Stable Audio tag", generator: "Stable Audio" },
  {
    pattern: /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|\bai-generated\b/i,
    label: "AI-Generated provenance flag",
    generator: "AI Generator (Declared)",
  },
];

const DAW_RULES = [
  { pattern: /\bfl\s*studio\b/i, label: "FL Studio" },
  { pattern: /\bableton\s*live\b/i, label: "Ableton Live" },
  { pattern: /\blogic\s*pro\b/i, label: "Logic Pro" },
  { pattern: /\bpro\s*tools\b/i, label: "Pro Tools" },
  { pattern: /\bsteinberg|cubase|nuendo\b/i, label: "Cubase / Steinberg" },
  { pattern: /\bstudio\s*one\b/i, label: "PreSonus Studio One" },
  { pattern: /\breaper\b/i, label: "REAPER" },
  { pattern: /\bgarageband\b/i, label: "GarageBand" },
  { pattern: /\badobe\s*audition\b/i, label: "Adobe Audition" },
  { pattern: /\baudacity\b/i, label: "Audacity" },
];

export function inspectMetadata(buf) {
  const head = buf.subarray(0, Math.min(buf.length, 65536)).toString("latin1");
  const tail =
    buf.length > 65536 ? buf.subarray(Math.max(65536, buf.length - 16384)).toString("latin1") : "";
  const printable = (`${head}\n${tail}`.match(/[A-Za-z0-9._:@/+ -]{4,160}/g) || []).join("\n");

  const tags = [];
  const dawTags = [];
  let suspectedGenerator = null;

  for (const rule of AI_SIGNATURE_RULES) {
    if (rule.pattern.test(printable)) {
      tags.push(rule.label);
      if (rule.generator && !suspectedGenerator) suspectedGenerator = rule.generator;
    }
  }
  for (const daw of DAW_RULES) {
    if (daw.pattern.test(printable)) {
      dawTags.push(daw.label);
      tags.push(`DAW: ${daw.label}`);
    }
  }
  if (/\blavf\d|\bffmpeg\b/i.test(printable)) tags.push("FFmpeg / Lavf encoder");
  const hasC2pa = /\bc2pa(?:\.assertions|\.claim|\.actions|\.signature|\.manifest)?\b/i.test(printable) || /\bjumb\b/i.test(printable);
  if (hasC2pa) tags.push("C2PA Content Credentials");

  return {
    detectedTags: [...new Set(tags)],
    dawTags: [...new Set(dawTags)],
    suspectedGenerator,
    hasC2pa,
  };
}

function measureStationaryComb(avgMag, binStart, binEnd, fullBandRef) {
  const safeStart = Math.max(6, binStart);
  const safeEnd = Math.min(avgMag.length - 7, binEnd);
  if (safeEnd <= safeStart + 10) return 0;

  const absFloor = Math.max(1e-5, fullBandRef * 0.0015);
  const peakBins = [];

  for (let k = safeStart; k <= safeEnd; k++) {
    const v = avgMag[k];
    if (v < absFloor) continue;
    if (v <= avgMag[k - 1] * 1.12 || v <= avgMag[k + 1] * 1.12) continue;

    let sum = 0;
    for (let d = 2; d <= 6; d++) sum += avgMag[k - d] + avgMag[k + d];
    const localMean = sum / 10;
    if (v > localMean * 2.15) peakBins.push(k);
  }

  let combScore = clamp((peakBins.length / 7) * 100, 0, 100);
  if (peakBins.length >= 4) {
    const diffs = [];
    for (let i = 1; i < peakBins.length; i++) diffs.push(peakBins[i] - peakBins[i - 1]);
    const m = avg(diffs);
    const cv = m > 0 ? std(diffs, m) / m : 1;
    if (cv < 0.32) combScore = clamp(combScore + 18, 0, 100);
  }
  return combScore;
}

function scoreVocoderFromAvgSpectrum(avgMag, sampleRate, isLossy) {
  const highFreqAvailable = sampleRate >= 37000;
  if (!highFreqAvailable) return { score: 22, hfRatio: 0, combIndex: 0 };

  const binHz = sampleRate / FFT_SIZE;
  const maxBin = avgMag.length - 1;
  const bin4k = Math.min(maxBin, Math.floor(4000 / binHz));
  const bin12k = Math.min(maxBin, Math.floor(12000 / binHz));
  const bin14k = Math.min(maxBin, Math.floor(14000 / binHz));
  const bin16k = Math.min(maxBin, Math.floor(16000 / binHz));
  const bin20k = Math.min(maxBin, Math.floor(20000 / binHz));

  let lowMidPower = 1e-12;
  for (let k = 2; k < bin4k; k++) lowMidPower += avgMag[k] * avgMag[k];
  lowMidPower /= Math.max(1, bin4k - 2);

  let midHighPower = 1e-12;
  for (let k = bin12k; k < bin16k; k++) midHighPower += avgMag[k] * avgMag[k];
  midHighPower /= Math.max(1, bin16k - bin12k);

  let ultraHighPower = 1e-12;
  for (let k = bin16k; k < bin20k; k++) ultraHighPower += avgMag[k] * avgMag[k];
  ultraHighPower /= Math.max(1, bin20k - bin16k);

  const hfRatio = Math.sqrt(ultraHighPower) / (Math.sqrt(midHighPower) + 1e-7);
  const fullBandRef = Math.sqrt(lowMidPower);
  const combIndex = measureStationaryComb(avgMag, bin14k, bin20k, fullBandRef);

  const midHighRelDb = 10 * Math.log10((midHighPower + 1e-12) / (lowMidPower + 1e-12));
  const midHighPresence = clamp((midHighRelDb - -44) / (-24 - -44), 0, 1);

  const rawCutoff =
    hfRatio < 0.04 ? 82 : hfRatio < 0.1 ? 64 : hfRatio < 0.22 ? 42 : hfRatio < 0.38 ? 24 : 12;
  const effectiveCutoff = 12 + (rawCutoff - 12) * midHighPresence;

  let score;
  if (isLossy) {
    score = Math.max(combIndex * 0.92, combIndex * 0.8 + effectiveCutoff * 0.2);
    if (combIndex < 35) score = Math.min(score, 45);
  } else {
    score = Math.max(
      combIndex * 0.88,
      effectiveCutoff * 0.72,
      combIndex * 0.62 + effectiveCutoff * 0.38
    );
  }

  return { score: Math.round(clamp(score, 0, 100)), hfRatio, combIndex: Math.round(combIndex) };
}

function scoreMacroDynamics(mono, sampleRate, globalPeak) {
  const blockLen = Math.max(256, Math.round(sampleRate * 0.4));
  const blockCount = Math.max(1, Math.floor(mono.length / blockLen));
  const activeRmsThreshold = Math.max(0.005, globalPeak * 0.03);

  const activeBlockRms = [];
  const activeBlockDb = [];
  let ceilingHits = 0;
  let activeEnergySum = 0;

  for (let b = 0; b < blockCount; b++) {
    const start = b * blockLen;
    const end = Math.min(mono.length, start + blockLen);
    let sumSq = 0;
    let bPeak = 0;
    for (let i = start; i < end; i++) {
      const s = mono[i];
      sumSq += s * s;
      const a = Math.abs(s);
      if (a > bPeak) bPeak = a;
    }
    const bRms = Math.sqrt(sumSq / Math.max(1, end - start));
    if (bRms >= activeRmsThreshold) {
      activeBlockRms.push(bRms);
      activeBlockDb.push(20 * Math.log10(bRms + 1e-7));
      activeEnergySum += bRms * bRms;
      if (bPeak >= globalPeak * 0.9) ceilingHits++;
    }
  }

  if (activeBlockRms.length === 0) {
    return { score: 18, plrDb: 14.0, lraDb: 8.0, peakCeilingPct: 0 };
  }

  const integratedRms = Math.sqrt(activeEnergySum / activeBlockRms.length);
  const plrDb = 20 * Math.log10(globalPeak / (integratedRms + 1e-7));
  const sortedDb = [...activeBlockDb].sort((a, b) => a - b);
  const lraDb = sortedDb.length >= 3 ? percentile(sortedDb, 0.9) - percentile(sortedDb, 0.1) : 6.0;
  const peakCeilingPct = ceilingHits / activeBlockRms.length;

  const plrRigidity = clamp(((14.0 - plrDb) / 8.5) * 100, 0, 100);
  const lraRigidity = clamp(((7.5 - lraDb) / 6.0) * 100, 0, 100);
  const ceilingRigidity = clamp(((peakCeilingPct - 0.25) / 0.6) * 100, 0, 100);

  return {
    score: Math.round(clamp(plrRigidity * 0.45 + lraRigidity * 0.35 + ceilingRigidity * 0.2, 0, 100)),
    plrDb,
    lraDb,
    peakCeilingPct,
  };
}

export function analyzeTrack(filePath, formatOverride = null) {
  const buf = readFileSync(filePath);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const metadata = inspectMetadata(buf);
  const wav = parseWav(buf);
  const fileFormat = (formatOverride || filePath.split(".").pop() || "WAV").toUpperCase();
  const isLossy = LOSSY_FORMATS.has(fileFormat);
  const highFreqAvailable = wav.sampleRate >= 37000;

  let globalPeak = 0;
  for (let i = 0; i < wav.mono.length; i++) {
    const a = Math.abs(wav.mono[i]);
    if (a > globalPeak) globalPeak = a;
  }

  const insufficientAudio = wav.durationSec < 1.0 || globalPeak < 1e-4 || wav.mono.length < FFT_SIZE;
  if (insufficientAudio) {
    const aiProb = metadata.suspectedGenerator ? 86 : 15;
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
      verdict: metadata.suspectedGenerator ? "Likely AI-Generated" : "Insufficient Audio Signal",
      suspectedGenerator: metadata.suspectedGenerator,
      metadataTags: metadata.detectedTags,
      dawTags: metadata.dawTags,
      hasC2pa: metadata.hasC2pa,
      metrics: {
        vocoderArtifacts14to22kHz: 18,
        spectralHaze4to12kHz: 18,
        dynamicRigidity: 18,
        stereoPhaseAnomaly: 18,
        crestFactorDb: 12.0,
        lraDb: 0,
        highFreqRatio: 0,
        combIndex: 0,
        stereoCorrelation: 1.0,
        hfStereoCorrelation: 1.0,
        highFreqAvailable,
        isMono: !wav.right,
      },
      visualConsole: "https://aisongchecker.me",
    };
  }

  const binHz = wav.sampleRate / FFT_SIZE;
  const maxBin = FFT_SIZE / 2 - 1;
  const bin4k = Math.min(maxBin, Math.floor(4000 / binHz));
  const bin12k = Math.min(maxBin, Math.floor(12000 / binHz));
  const maxStart = Math.max(0, wav.mono.length - FFT_SIZE);

  const frameMags = new Array(FRAMES_COUNT);
  const frameRms = new Array(FRAMES_COUNT);
  const frameGatedFlatness = new Array(FRAMES_COUNT);
  const activeRmsThreshold = Math.max(0.005, globalPeak * 0.04);

  for (let f = 0; f < FRAMES_COUNT; f++) {
    const start = Math.floor((f / Math.max(1, FRAMES_COUNT - 1)) * maxStart);
    const slice = wav.mono.subarray(start, start + FFT_SIZE);

    let sumSq = 0;
    for (let i = 0; i < slice.length; i++) sumSq += slice[i] * slice[i];
    frameRms[f] = Math.sqrt(sumSq / Math.max(1, slice.length));

    const mag = fftMagnitude(slice);
    frameMags[f] = mag;

    let fullPowerSum = 1e-12;
    for (let k = 2; k < bin12k; k++) fullPowerSum += mag[k] * mag[k];
    const fullMeanPower = fullPowerSum / Math.max(1, bin12k - 2);

    const hazeCount = Math.max(1, bin12k - bin4k);
    let logPowerSum = 0;
    let linPowerSum = 0;
    for (let k = bin4k; k < bin12k; k++) {
      const p = mag[k] * mag[k] + 1e-12;
      logPowerSum += Math.log(p);
      linPowerSum += p;
    }
    const bandMeanPower = linPowerSum / hazeCount;
    const sfmPower = Math.exp(logPowerSum / hazeCount) / (bandMeanPower + 1e-12);
    const relBandDb = 10 * Math.log10((bandMeanPower + 1e-12) / (fullMeanPower + 1e-12));
    const energyGate = clamp((relBandDb - -38) / (-18 - -38), 0, 1);

    frameGatedFlatness[f] = sfmPower * energyGate;
  }

  let activeIndices = [];
  for (let f = 0; f < FRAMES_COUNT; f++) {
    if (frameRms[f] >= activeRmsThreshold) activeIndices.push(f);
  }
  if (activeIndices.length < 6) {
    activeIndices = Array.from({ length: FRAMES_COUNT }, (_, i) => i)
      .sort((a, b) => frameRms[b] - frameRms[a])
      .slice(0, Math.max(6, Math.floor(FRAMES_COUNT * 0.2)));
  }

  const avgMag = new Float32Array(FFT_SIZE / 2);
  for (const idx of activeIndices) {
    const m = frameMags[idx];
    for (let k = 0; k < avgMag.length; k++) avgMag[k] += m[k];
  }
  for (let k = 0; k < avgMag.length; k++) avgMag[k] /= activeIndices.length;

  const vocoder = scoreVocoderFromAvgSpectrum(avgMag, wav.sampleRate, isLossy);

  const activeHazeVals = activeIndices.map((idx) => frameGatedFlatness[idx]);
  const meanFlat = avg(activeHazeVals);
  const flatStd = std(activeHazeVals, meanFlat);
  const hazeLevel = clamp(((meanFlat - 0.06) / 0.36) * 100, 0, 100);
  const regularityGate = clamp((hazeLevel - 20) / 35, 0, 1);
  const rawRegularity = clamp(((0.08 - flatStd) / 0.07) * 100, 0, 100);
  const hazeScore = Math.round(clamp(hazeLevel * 0.72 + rawRegularity * regularityGate * 0.28, 0, 100));

  const dynamics = scoreMacroDynamics(wav.mono, wav.sampleRate, globalPeak);

  let stereoCorr = 1.0;
  let hfStereoCorr = 1.0;
  let isMono = !wav.right || wav.right.length !== wav.left.length;
  let stereoScore = 18;

  if (!isMono && wav.right) {
    let dot = 0, lSq = 0, rSq = 0, diffSq = 0, sumSq = 0;
    let hfDot = 0, hfLSq = 0, hfRSq = 0;
    const stride = Math.max(1, Math.floor(wav.left.length / 88200));
    for (let i = 1; i < wav.left.length; i += stride) {
      const l = wav.left[i];
      const r = wav.right[i];
      dot += l * r;
      lSq += l * l;
      rSq += r * r;
      const d = l - r;
      const s = l + r;
      diffSq += d * d;
      sumSq += s * s;

      const dL = l - wav.left[i - 1];
      const dR = r - wav.right[i - 1];
      hfDot += dL * dR;
      hfLSq += dL * dL;
      hfRSq += dR * dR;
    }
    stereoCorr = dot / (Math.sqrt(lSq * rSq) + 1e-7);
    hfStereoCorr = hfDot / (Math.sqrt(hfLSq * hfRSq) + 1e-7);

    const sideRatio = diffSq / (sumSq + 1e-9);
    if (sideRatio < 0.002 && stereoCorr > 0.995) {
      isMono = true;
      stereoScore = 18;
    } else {
      const phaseMismatch = Math.max(0, stereoCorr - hfStereoCorr);
      if (hfStereoCorr < -0.05) stereoScore = 82;
      else if (hfStereoCorr < 0.12 && phaseMismatch > 0.32) stereoScore = 74;
      else if (stereoCorr < 0.15) stereoScore = 72;
      else if (hfStereoCorr < 0.18 && phaseMismatch > 0.2) stereoScore = 54;
      else if (hfStereoCorr < 0.22) stereoScore = 40;
      else stereoScore = 18;
    }
  }

  // Timeline segments
  const segCount =
    wav.durationSec <= 15 ? 8 : Math.min(12, Math.max(8, Math.round(wav.durationSec / 15)));
  const framesPerSeg = FRAMES_COUNT / segCount;
  const samplesPerSeg = Math.floor(wav.mono.length / segCount);
  const segProbs = [];

  for (let s = 0; s < segCount; s++) {
    const fStart = Math.floor(s * framesPerSeg);
    const fEnd = Math.min(FRAMES_COUNT, Math.max(fStart + 1, Math.floor((s + 1) * framesPerSeg)));

    const segAvgMag = new Float32Array(FFT_SIZE / 2);
    const segFlats = [];
    let segActiveCount = 0;
    for (let f = fStart; f < fEnd; f++) {
      if (frameRms[f] >= activeRmsThreshold * 0.8) {
        const m = frameMags[f];
        for (let k = 0; k < segAvgMag.length; k++) segAvgMag[k] += m[k];
        segFlats.push(frameGatedFlatness[f]);
        segActiveCount++;
      }
    }
    if (segActiveCount === 0) {
      for (let f = fStart; f < fEnd; f++) {
        const m = frameMags[f];
        for (let k = 0; k < segAvgMag.length; k++) segAvgMag[k] += m[k];
        segFlats.push(frameGatedFlatness[f]);
        segActiveCount++;
      }
    }
    for (let k = 0; k < segAvgMag.length; k++) segAvgMag[k] /= segActiveCount;

    const segVocoder = scoreVocoderFromAvgSpectrum(segAvgMag, wav.sampleRate, isLossy);
    const segHaze = Math.round(clamp(((avg(segFlats) - 0.06) / 0.36) * 100, 0, 100));

    const segAudioStart = s * samplesPerSeg;
    const segAudioEnd =
      s === segCount - 1 ? wav.mono.length : Math.min(wav.mono.length, (s + 1) * samplesPerSeg);
    const segSlice = wav.mono.subarray(segAudioStart, segAudioEnd);
    let segPeak = 0;
    for (let i = 0; i < segSlice.length; i++) {
      const a = Math.abs(segSlice[i]);
      if (a > segPeak) segPeak = a;
    }
    const segDyn = segPeak > 1e-4 ? scoreMacroDynamics(segSlice, wav.sampleRate, segPeak).score : 18;

    const segAi = Math.round(
      clamp(
        highFreqAvailable
          ? segVocoder.score * 0.44 + segHaze * 0.34 + segDyn * 0.22
          : segHaze * 0.58 + segDyn * 0.42,
        0,
        100
      )
    );
    segProbs.push(segAi);
  }

  const base = highFreqAvailable
    ? vocoder.score * 0.36 + hazeScore * 0.28 + dynamics.score * 0.22 + stereoScore * 0.14
    : vocoder.score * 0.08 + hazeScore * 0.42 + dynamics.score * 0.32 + stereoScore * 0.18;

  const sortedProbs = [...segProbs].sort((a, b) => a - b);
  const segMean = avg(sortedProbs);
  const segP90 = percentile(sortedProbs, 0.9);
  const segP10 = percentile(sortedProbs, 0.1);
  let weighted = base * 0.65 + segMean * 0.2 + segP90 * 0.15;

  if (segP90 >= 66 && segP10 <= 34 && weighted < 44) {
    weighted = 44 + (segP90 - 66) * 0.35;
  }

  if (metadata.suspectedGenerator) {
    weighted = Math.max(weighted, 84);
    weighted = clamp(weighted + 7, 0, 99);
  }

  const aiProb = Math.round(clamp(weighted, 2, 99));
  const verdict =
    aiProb >= 68 ? "Likely AI-Generated" : aiProb >= 40 ? "Hybrid / AI-Assisted" : "Likely Human-Made";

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
    dawTags: metadata.dawTags,
    hasC2pa: metadata.hasC2pa,
    metrics: {
      vocoderArtifacts14to22kHz: vocoder.score,
      spectralHaze4to12kHz: hazeScore,
      dynamicRigidity: dynamics.score,
      stereoPhaseAnomaly: stereoScore,
      crestFactorDb: Number(dynamics.plrDb.toFixed(1)),
      lraDb: Number(dynamics.lraDb.toFixed(1)),
      highFreqRatio: Number(vocoder.hfRatio.toFixed(3)),
      combIndex: vocoder.combIndex,
      stereoCorrelation: Number(stereoCorr.toFixed(2)),
      hfStereoCorrelation: Number(hfStereoCorr.toFixed(2)),
      highFreqAvailable,
      isMono,
    },
    visualConsole: "https://aisongchecker.me",
  };
}

// Run CLI only when executed directly
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("check-song.mjs") || process.argv[1].endsWith("check-song"));

if (isDirectRun) {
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
    console.log(`\n🎵 AI Song Checker CLI v1.1 — ${report.file}`);
    console.log(
      `   Specs   : ${(report.specs.sampleRate / 1000).toFixed(1)} kHz · ${report.specs.channels}ch · ${report.specs.durationSec}s`
    );
    console.log(`   Verdict : ${report.verdict} (${report.aiProbability}% AI likelihood)`);
    if (report.suspectedGenerator) console.log(`   AI Tag  : ${report.suspectedGenerator}`);
    if (report.dawTags.length > 0) console.log(`   DAW Tag : ${report.dawTags.join(", ")}`);
    if (report.hasC2pa) console.log(`   C2PA    : Content Credentials detected`);
    console.log(`   SHA-256 : ${report.sha256.slice(0, 20)}…`);
    console.log(
      `   Meters  : Vocoder ${report.metrics.vocoderArtifacts14to22kHz}/100 (Comb ${report.metrics.combIndex}) | Haze ${report.metrics.spectralHaze4to12kHz}/100 | Dynamics ${report.metrics.dynamicRigidity}/100 (PLR ${report.metrics.crestFactorDb} dB, LRA ${report.metrics.lraDb} dB) | Stereo ${report.metrics.stereoPhaseAnomaly}/100`
    );
    console.log(`\n→ Inspect full 0–22 kHz FFT spectrogram & timeline heatmap: https://aisongchecker.me\n`);
  }
}
