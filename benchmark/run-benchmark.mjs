#!/usr/bin/env node
/**
 * Reproducible 2026 DSP Calibration Benchmark Runner (Zero Dependencies)
 * Synthesizes 8 deterministic acoustic & metadata stress-test WAV fixtures,
 * runs check-song.mjs (v1.1), asserts false-positive & recall bounds, and writes results-2026-12.json.
 *
 * Usage:
 *   node benchmark/run-benchmark.mjs
 *   bun benchmark/run-benchmark.mjs
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeTrack } from "../check-song.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function padEven(buf) {
  return buf.length % 2 === 1 ? Buffer.concat([buf, Buffer.from([0])]) : buf;
}

function makeChunk(id, payloadBuf) {
  const header = Buffer.alloc(8);
  header.write(id, 0, 4, "ascii");
  header.writeUInt32LE(payloadBuf.length, 4);
  return Buffer.concat([header, padEven(payloadBuf)]);
}

function makeListInfoChunk(entries) {
  const parts = [Buffer.from("INFO", "ascii")];
  for (const [key, val] of Object.entries(entries)) {
    parts.push(makeChunk(key.slice(0, 4).padEnd(4, " "), Buffer.from(`${val}\0`, "utf8")));
  }
  return makeChunk("LIST", Buffer.concat(parts));
}

function encodeWav({ left, right = null, sampleRate = 44100, extraChunks = [] }) {
  const channels = right ? 2 : 1;
  const frames = left.length;
  const fmtPayload = Buffer.alloc(16);
  fmtPayload.writeUInt16LE(1, 0);
  fmtPayload.writeUInt16LE(channels, 2);
  fmtPayload.writeUInt32LE(sampleRate, 4);
  fmtPayload.writeUInt32LE(sampleRate * channels * 2, 8);
  fmtPayload.writeUInt16LE(channels * 2, 12);
  fmtPayload.writeUInt16LE(16, 14);

  const pcmBuf = Buffer.alloc(frames * channels * 2);
  let p = 0;
  for (let i = 0; i < frames; i++) {
    pcmBuf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), p);
    p += 2;
    if (right) {
      pcmBuf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), p);
      p += 2;
    }
  }

  const body = Buffer.concat([
    Buffer.from("WAVE", "ascii"),
    makeChunk("fmt ", fmtPayload),
    ...extraChunks,
    makeChunk("data", pcmBuf),
  ]);
  const riff = Buffer.alloc(8);
  riff.write("RIFF", 0, 4, "ascii");
  riff.writeUInt32LE(body.length, 4);
  return Buffer.concat([riff, body]);
}

function generateAcousticGuitar(durationSec = 10, sampleRate = 44100, seed = 101) {
  const rand = mulberry32(seed);
  const n = Math.floor(durationSec * sampleRate);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const notes = [196.0, 246.94, 293.66, 329.63, 220.0, 261.63, 392.0, 196.0];
  const noteDur = durationSec / notes.length;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const noteIdx = Math.min(notes.length - 1, Math.floor(t / noteDur));
    const localT = t - noteIdx * noteDur;
    const f0 = notes[noteIdx];
    const env = Math.min(1, localT / 0.012) * Math.exp(-localT * 3.1);
    const sig =
      0.52 * Math.sin(2 * Math.PI * f0 * t) +
      0.24 * Math.sin(2 * Math.PI * f0 * 2 * t + 0.3) +
      0.11 * Math.sin(2 * Math.PI * f0 * 3 * t + 0.7) +
      0.04 * Math.sin(2 * Math.PI * f0 * 4 * t);
    left[i] = sig * env + (rand() * 2 - 1) * 0.002;
    right[i] = sig * env * 0.96 + (rand() * 2 - 1) * 0.002;
  }
  return { left, right, sampleRate };
}

function generateSunoStyleVocoder(durationSec = 10, sampleRate = 44100, seed = 202) {
  const rand = mulberry32(seed);
  const n = Math.floor(durationSec * sampleRate);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const combFreqs = [14250, 14940, 15630, 16320, 17010, 17700, 18390, 19080];
  const shimmerFreqs = Array.from({ length: 26 }, (_, k) => 4300 + k * 290 + (rand() - 0.5) * 40);
  let lpL = 0, lpR = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const base =
      0.42 * Math.sin(2 * Math.PI * 110 * t) +
      0.28 * Math.sin(2 * Math.PI * 220 * t) +
      0.22 * Math.sin(2 * Math.PI * 440 * t);
    const wnL = rand() * 2 - 1;
    const wnR = rand() * 2 - 1;
    lpL = lpL * 0.3 + wnL * 0.7;
    lpR = lpR * 0.3 + wnR * 0.7;
    let shim = 0;
    for (let k = 0; k < shimmerFreqs.length; k++) shim += Math.sin(2 * Math.PI * shimmerFreqs[k] * t + k * 1.1);
    shim /= shimmerFreqs.length;
    let comb = 0;
    for (let k = 0; k < combFreqs.length; k++) comb += Math.sin(2 * Math.PI * combFreqs[k] * t);
    comb = (comb / combFreqs.length) * 0.085;
    left[i] = Math.tanh((base + shim * 0.45 + (wnL - lpL) * 0.24 + comb) * 2.4) * 0.94;
    right[i] = Math.tanh((base + shim * 0.45 - (wnR - lpR) * 0.24 + comb) * 2.4) * 0.94;
  }
  return { left, right, sampleRate };
}

function generateHybridTrack(durationSec = 12, sampleRate = 44100, seed = 404) {
  const human = generateAcousticGuitar(durationSec / 2, sampleRate, seed);
  const ai = generateSunoStyleVocoder(durationSec / 2, sampleRate, seed + 1);
  const left = new Float32Array(human.left.length + ai.left.length);
  const right = new Float32Array(human.right.length + ai.right.length);
  left.set(human.left, 0);
  left.set(ai.left, human.left.length);
  right.set(human.right, 0);
  right.set(ai.right, human.right.length);
  return { left, right, sampleRate };
}

function generateHumanEdmCutoff(durationSec = 10, sampleRate = 44100, seed = 505) {
  const rand = mulberry32(seed);
  const n = Math.floor(durationSec * sampleRate);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const beatPos = (t * 2.13) % 1;
    const kick = Math.sin(2 * Math.PI * (52 + 95 * Math.exp(-beatPos * 28)) * t) * Math.exp(-beatPos * 14) * 0.72;
    const sidechain = Math.min(1, beatPos / 0.25);
    const synth =
      (0.32 * Math.sin(2 * Math.PI * 220 * t) +
        0.18 * Math.sin(2 * Math.PI * 660 * t) +
        0.12 * Math.sin(2 * Math.PI * 1320 * t) +
        0.06 * Math.sin(2 * Math.PI * 3520 * t) +
        0.04 * Math.sin(2 * Math.PI * 8800 * t) +
        0.03 * Math.sin(2 * Math.PI * 13500 * t)) *
      sidechain;
    const sectionGain = t > 4.5 && t < 7.0 ? 0.45 : 1.0;
    left[i] = Math.tanh((kick + synth * 1.05 + (rand() * 2 - 1) * 0.004) * 1.45 * sectionGain) * 0.88;
    right[i] = Math.tanh((kick + synth * 0.94 + (rand() * 2 - 1) * 0.004) * 1.45 * sectionGain) * 0.88;
  }
  return { left, right, sampleRate };
}

function generateMonoVocal22k(durationSec = 10, sampleRate = 22050, seed = 606) {
  const rand = mulberry32(seed);
  const n = Math.floor(durationSec * sampleRate);
  const left = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const phrase = Math.sin(2 * Math.PI * 0.45 * t) > -0.25 ? 1 : 0.05;
    const f0 = 185 * (1 + 0.015 * Math.sin(2 * Math.PI * 5.2 * t));
    const voice =
      0.5 * Math.sin(2 * Math.PI * f0 * t) +
      0.26 * Math.sin(2 * Math.PI * f0 * 2 * t) +
      0.16 * Math.sin(2 * Math.PI * f0 * 3 * t) +
      0.08 * Math.sin(2 * Math.PI * f0 * 5 * t);
    left[i] = voice * phrase * (0.45 + 0.45 * Math.abs(Math.sin(2 * Math.PI * 0.9 * t))) + (rand() * 2 - 1) * 0.003;
  }
  return { left, right: null, sampleRate };
}

const workDir = mkdtempSync(join(tmpdir(), "aisc-bench-"));
const results = [];

try {
  const cases = [
    {
      id: "01",
      file: "01-acoustic-quiet-guitar.wav",
      format: "WAV",
      audio: generateAcousticGuitar(10, 44100),
      chunks: [makeListInfoChunk({ ISFT: "FL Studio 21 / Adobe Audition 2026" })],
      expect: (r) => r.aiProbability <= 25 && r.suspectedGenerator === null,
    },
    {
      id: "02",
      file: "02-suno-vocoder-shimmer.wav",
      format: "WAV",
      audio: generateSunoStyleVocoder(10, 44100),
      chunks: [],
      expect: (r) => r.aiProbability >= 72,
    },
    {
      id: "03",
      file: "03-suno-tagged-export.wav",
      format: "WAV",
      audio: generateAcousticGuitar(8, 44100, 303),
      chunks: [makeListInfoChunk({ ISFT: "Suno AI v4.5 Chirp-v4" })],
      expect: (r) => r.aiProbability >= 88 && r.suspectedGenerator === "Suno AI",
    },
    {
      id: "04",
      file: "04-hybrid-live-plus-ai-chorus.wav",
      format: "WAV",
      audio: generateHybridTrack(12, 44100),
      chunks: [],
      expect: (r) => r.aiProbability >= 38 && r.aiProbability <= 66,
    },
    {
      id: "05",
      file: "05-human-edm-mp3-cutoff.wav",
      format: "MP3",
      audio: generateHumanEdmCutoff(10, 44100),
      chunks: [makeListInfoChunk({ ISFT: "Ableton Live 12 / LAME3.100" })],
      expect: (r) => r.aiProbability <= 48 && r.metrics.vocoderArtifacts14to22kHz <= 45,
    },
    {
      id: "06",
      file: "06-mono-vocal-22khz-mic.wav",
      format: "WAV",
      audio: generateMonoVocal22k(10, 22050),
      chunks: [makeListInfoChunk({ ISFT: "PreSonus Studio One 6" })],
      expect: (r) => r.aiProbability <= 30 && !r.metrics.highFreqAvailable && r.suspectedGenerator === null,
    },
    {
      id: "07",
      file: "07-c2pa-jumbf-manifest.wav",
      format: "WAV",
      audio: { left: new Float32Array(44100 * 2), right: null, sampleRate: 44100 },
      chunks: [
        makeChunk(
          "jumb",
          Buffer.from('c2pa.manifest claim_generator="Suno-Studio-C2PA/2.0" trainedAlgorithmicMedia', "utf8")
        ),
      ],
      expect: (r) => r.hasC2pa === true,
    },
    {
      id: "08",
      file: "08-sub-1s-silence.wav",
      format: "WAV",
      audio: { left: new Float32Array(44100 * 0.4), right: null, sampleRate: 44100 },
      chunks: [],
      expect: (r) => r.aiProbability <= 20,
    },
  ];

  let passed = 0;
  for (const c of cases) {
    const buf = encodeWav({
      left: c.audio.left,
      right: c.audio.right,
      sampleRate: c.audio.sampleRate,
      extraChunks: c.chunks,
    });
    const fp = join(workDir, c.file);
    writeFileSync(fp, buf);
    const report = analyzeTrack(fp, c.format);
    const ok = c.expect(report);
    if (ok) passed++;
    results.push({
      id: c.id,
      fixture: c.file,
      formatMode: c.format,
      pass: ok,
      aiProbability: report.aiProbability,
      verdict: report.verdict,
      suspectedGenerator: report.suspectedGenerator,
      dawTags: report.dawTags,
      hasC2pa: report.hasC2pa,
      metrics: report.metrics,
    });
    console.log(
      `${ok ? "PASS" : "FAIL"} [${c.id}] ${c.file} (${c.format}) => ${report.aiProbability}% (${report.verdict}) | Voc=${report.metrics.vocoderArtifacts14to22kHz} Haze=${report.metrics.spectralHaze4to12kHz} Dyn=${report.metrics.dynamicRigidity} Stereo=${report.metrics.stereoPhaseAnomaly}`
    );
  }

  const outPath = join(__dirname, "results-2026-12.json");
  writeFileSync(
    outPath,
    JSON.stringify(
      {
        engineVersion: "1.1.0",
        generatedAt: "2026-12-05",
        methodology: "Deterministic synthetic acoustic & metadata stress-test suite (zero external dependencies)",
        liveBenchmarkPage: "https://aisongchecker.me/benchmark/2026-ai-music-detector-benchmark",
        passed,
        total: cases.length,
        results,
      },
      null,
      2
    ) + "\n"
  );

  console.log(`\nBenchmark complete: ${passed}/${cases.length} passed. Wrote ${outPath}`);
  if (passed !== cases.length) process.exit(1);
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
