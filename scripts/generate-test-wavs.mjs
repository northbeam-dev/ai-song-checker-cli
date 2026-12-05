#!/usr/bin/env node
// Generates 2 deterministic 44.1 kHz stereo test WAVs locally to verify check-song.mjs
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("samples", { recursive: true });

function writeStereoWav(path, left, right, sr, meta = "") {
  const dataSize = left.length * 4;
  const metaBuf = meta ? Buffer.from(meta, "latin1") : Buffer.alloc(0);
  const pad = metaBuf.length % 2 ? 1 : 0;
  const infoSize = metaBuf.length ? 12 + metaBuf.length + pad : 0;
  const buf = Buffer.alloc(44 + dataSize + infoSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize + infoSize, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  let p = 44;
  for (let i = 0; i < left.length; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), p);
    buf.writeInt16LE(Math.round(r * 32767), p + 2);
    p += 4;
  }
  if (metaBuf.length) {
    buf.write("LIST", p);
    buf.writeUInt32LE(4 + metaBuf.length + pad, p + 4);
    buf.write("INFO", p + 8);
    metaBuf.copy(buf, p + 12);
  }
  writeFileSync(path, buf);
}

const sr = 44100;
const len = sr * 4;
let seed = 1337;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5);

// 1. Synthetic vocoder + brickwalled demo
const sl = new Float32Array(len);
const srArr = new Float32Array(len);
for (let i = 0; i < len; i++) {
  const t = i / sr;
  const sig = 0.25 * Math.sin(2 * Math.PI * 220 * t) + 0.15 * Math.sin(2 * Math.PI * 330 * t);
  const comb = 0.05 * (Math.sin(2 * Math.PI * 15200 * t) + Math.sin(2 * Math.PI * 16400 * t) + Math.sin(2 * Math.PI * 17600 * t));
  const noise = rand() * 0.2;
  sl[i] = Math.tanh((sig + comb + noise) * 2.1) * 0.88;
  srArr[i] = Math.tanh((sig + comb - noise * 0.8) * 2.1) * 0.88;
}
writeStereoWav("samples/synthetic-demo.wav", sl, srArr, sr, "ISFT\x12\x00\x00\x00Suno-v4.5-Audio\x00");

// 2. Organic plucked acoustic demo
const al = new Float32Array(len);
const ar = new Float32Array(len);
const notes = [
  [0.05, 196], [0.62, 246.94], [1.14, 293.66], [1.75, 392], [2.41, 329.63], [3.08, 220],
];
for (let i = 0; i < len; i++) {
  const t = i / sr;
  let l = 0, r = 0;
  for (const [st, f] of notes) {
    const dt = t - st;
    if (dt < 0 || dt > 1.8) continue;
    const env = Math.exp(-dt * 2.8) * (1 - Math.exp(-dt * 180));
    const tone = 0.55 * Math.sin(2 * Math.PI * f * dt) + 0.22 * Math.sin(2 * Math.PI * f * 2 * dt) * Math.exp(-dt * 1.5);
    l += tone * env * 0.52;
    r += tone * env * 0.48;
  }
  al[i] = l + rand() * 0.002;
  ar[i] = r + rand() * 0.002;
}
writeStereoWav("samples/acoustic-demo.wav", al, ar, sr);
console.log("Generated samples/synthetic-demo.wav and samples/acoustic-demo.wav");
