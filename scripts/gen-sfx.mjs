#!/usr/bin/env node
/**
 * gen-sfx.mjs — zero-dependency procedural SFX/ambient generator for MIST.
 * Run: node scripts/gen-sfx.mjs  →  writes 16-bit PCM WAVs into public/audio/
 *
 * All audio is computed in Float32 at 44100 Hz, normalized to -3 dBFS peak.
 * Anything random uses a seeded mulberry32 RNG so output is deterministic.
 * 24 s ambients are rendered 2 s long and the tail is crossfaded into the
 * head, so they loop seamlessly.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const TAU = Math.PI * 2;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio');
const NORM_PEAK = Math.pow(10, -3 / 20); // -3 dBFS ≈ 0.7079

// ---------------------------------------------------------------- WAV writer
function writeWav(path, channels) {
  const nCh = channels.length;
  const n = channels[0].length;
  const dataSize = n * nCh * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);          // fmt chunk size
  buf.writeUInt16LE(1, 20);           // PCM
  buf.writeUInt16LE(nCh, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * nCh * 2, 28);
  buf.writeUInt16LE(nCh * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < nCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      buf.writeInt16LE(Math.round(s * 32767), o);
      o += 2;
    }
  }
  writeFileSync(path, buf);
  return buf.length;
}

// ---------------------------------------------------------------- utilities
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function freq(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note: ${name}`);
  const s = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  const midi = s + (Number(m[3]) + 1) * 12;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const buf = (dur) => new Float32Array(Math.round(dur * SR));

function noiseBuf(n, rng) {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rng() * 2 - 1;
  return x;
}

// ------------------------------------------------------------------ filters
function lowpass(x, fc) {
  const a = 1 - Math.exp(-TAU * fc / SR);
  const y = new Float32Array(x.length);
  let s = 0;
  for (let i = 0; i < x.length; i++) { s += a * (x[i] - s); y[i] = s; }
  return y;
}

function highpass(x, fc) {
  const l = lowpass(x, fc);
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[i] - l[i];
  return y;
}

// constant-Q biquad bandpass; fc may be fixed or a function of time (seconds)
function bandpassVar(x, fcOf, Q = 1) {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b2 = 0, a1 = 0, a2 = 0, step = -1;
  for (let i = 0; i < x.length; i++) {
    const s = i >> 4; // refresh coefficients every 16 samples
    if (s !== step) {
      step = s;
      const f = Math.max(20, typeof fcOf === 'function' ? fcOf(i / SR) : fcOf);
      const w = TAU * f / SR, al = Math.sin(w) / (2 * Q), cw = Math.cos(w), a0 = 1 + al;
      b0 = al / a0; b2 = -al / a0; a1 = -2 * cw / a0; a2 = (1 - al) / a0;
    }
    const v = x[i];
    const o = b0 * v + b2 * x2 - a1 * y1 - a2 * y2;
    y[i] = o; x2 = x1; x1 = v; y2 = y1; y1 = o;
  }
  return y;
}
const bandpass = (x, fc, Q = 1) => bandpassVar(x, fc, Q);

function lowpassSweep(x, f0, f1) {
  const y = new Float32Array(x.length);
  let s = 0;
  const n = x.length;
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) : 1;
    const fc = f0 * Math.pow(f1 / f0, k);
    const a = 1 - Math.exp(-TAU * fc / SR);
    s += a * (x[i] - s);
    y[i] = s;
  }
  return y;
}

// --------------------------------------------------------------- oscillator
// Percussive mode: linear attack then exponential decay (tau = `decay`).
// ADSR mode (when `sustain` is set): attack → decay-to-sustain → release.
function addOsc(dst, o) {
  const {
    freq: f0, freqEnd = f0, start = 0, dur, type = 'sine', amp = 1,
    attack = 0.005, decay, release = 0, sustain,
    vibFreq = 0, vibDepth = 0, tremFreq = 0, tremDepth = 0,
    lfo, // {freq, depth, phase} — slow amp LFO (absolute time, for loop-periodic pads)
  } = o;
  const i0 = Math.max(0, Math.round(start * SR));
  const n = Math.min(dst.length - i0, Math.round(dur * SR));
  if (n <= 0) return;
  const tau = decay ?? dur / 3;
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const k = n > 1 ? i / (n - 1) : 1;
    let f = f0 * Math.pow(freqEnd / f0, k); // exponential glide
    if (vibDepth) f *= 1 + vibDepth * Math.sin(TAU * vibFreq * t);
    ph += TAU * f / SR;
    const p = ph / TAU, frac = p - Math.floor(p);
    let s;
    if (type === 'saw') s = 2 * frac - 1;
    else if (type === 'square') s = frac < 0.5 ? 1 : -1;
    else if (type === 'tri') s = 1 - 4 * Math.abs(frac - 0.5);
    else s = Math.sin(ph);
    let e;
    if (sustain !== undefined) {
      const a = Math.max(attack, 0.001);
      const r = Math.max(release || attack, 0.005);
      const tEnd = Math.max(dur - r, a);
      if (t < a) e = t / a;
      else if (t < tEnd) e = sustain + (1 - sustain) * Math.exp(-(t - a) / (decay ?? 0.08));
      else e = sustain * Math.exp(-(t - tEnd) / (r / 3));
    } else {
      e = t < attack ? t / attack : Math.exp(-(t - attack) / tau);
    }
    if (tremDepth) e *= 1 + tremDepth * Math.sin(TAU * tremFreq * t);
    if (lfo) e *= 1 + lfo.depth * Math.sin(TAU * lfo.freq * ((i0 + i) / SR) + (lfo.phase || 0));
    dst[i0 + i] += s * e * amp;
  }
}

function addNoise(dst, o) {
  const { start = 0, dur, amp = 1, attack = 0.002, decay, rng, filter, env } = o;
  const i0 = Math.max(0, Math.round(start * SR));
  const n = Math.min(dst.length - i0, Math.round(dur * SR));
  if (n <= 0) return;
  let tmp = noiseBuf(n, rng);
  if (filter) tmp = filter(tmp);
  const tau = decay ?? dur / 3;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const e = env ? env(t) : (t < attack ? t / attack : Math.exp(-(t - attack) / tau));
    dst[i0 + i] += tmp[i] * e * amp;
  }
}

// ------------------------------------------------------------------- reverb
function comb(x, delaySec, fb) {
  const D = Math.max(1, Math.round(delaySec * SR));
  const d = new Float32Array(D);
  const y = new Float32Array(x.length);
  let idx = 0;
  for (let i = 0; i < x.length; i++) {
    const delayed = d[idx];
    d[idx] = x[i] + delayed * fb;
    y[i] = delayed;
    idx = (idx + 1) % D;
  }
  return y;
}

function reverb(x, { delays = [0.097, 0.137, 0.181], fb = 0.35, mix = 0.25 } = {}) {
  const y = new Float32Array(x.length);
  const scale = mix / delays.length;
  for (const d of delays) {
    const c = comb(x, d, fb);
    for (let i = 0; i < x.length; i++) y[i] += c[i] * scale;
  }
  const dry = 1 - mix;
  for (let i = 0; i < x.length; i++) y[i] += x[i] * dry;
  return y;
}

function reverbStereo(L, R, mix = 0.15) {
  return [
    reverb(L, { delays: [0.097, 0.137, 0.181], fb: 0.35, mix }),
    reverb(R, { delays: [0.113, 0.149, 0.197], fb: 0.35, mix }),
  ];
}

// Crossfade the tail of an over-long render into the head → seamless loop.
function foldLoop(channels, durSec, fade = 2) {
  const D = Math.round(durSec * SR);
  const F = Math.round(fade * SR);
  return channels.map((x) => {
    const y = new Float32Array(D);
    for (let i = 0; i < D; i++) {
      y[i] = i < F ? x[i] * (i / F) + x[D + i] * (1 - i / F) : x[i];
    }
    return y;
  });
}

// ------------------------------------------------------------ voice helpers
function addBell(dst, { freq: f, start = 0, dur = 0.8, amp = 0.5 }) {
  addOsc(dst, { freq: f, start, dur, amp, attack: 0.002, decay: dur * 0.3 });
  addOsc(dst, { freq: f * 2.76, start, dur: dur * 0.6, amp: amp * 0.3, attack: 0.002, decay: dur * 0.1 });
  addOsc(dst, { freq: f * 5.4, start, dur: dur * 0.3, amp: amp * 0.08, attack: 0.001, decay: dur * 0.05 });
}

function addHorn(dst, { freq: f, start = 0, dur, amp = 0.5 }) {
  addOsc(dst, { freq: f, start, dur, amp, attack: 0.035, sustain: 0.8, release: 0.08, decay: 0.1, vibFreq: 5, vibDepth: 0.004 });
  addOsc(dst, { freq: f * 2, start, dur, amp: amp * 0.25, attack: 0.04, sustain: 0.6, release: 0.08 });
  addOsc(dst, { freq: f * 3, start, dur, amp: amp * 0.08, attack: 0.05, sustain: 0.4, release: 0.08 });
}

function addBrass(dst, { freq: f, start, dur, amp = 0.25 }) {
  for (const det of [0.996, 1.004]) { // gentle detune pair = chorus
    addOsc(dst, { freq: f * det, start, dur, type: 'saw', amp, attack: 0.02, sustain: 0.6, release: 0.12, decay: 0.12 });
    addOsc(dst, { freq: f * det * 0.5, start, dur, type: 'square', amp: amp * 0.5, attack: 0.02, sustain: 0.5, release: 0.12 });
  }
}

function addTimp(dst, rng, t0, amp = 0.5) {
  addOsc(dst, { freq: 85, freqEnd: 50, start: t0, dur: 0.3, amp, attack: 0.003, decay: 0.09 });
  addNoise(dst, { start: t0, dur: 0.06, amp: amp * 0.3, attack: 0.001, decay: 0.02, rng, filter: (x) => lowpass(x, 300) });
}

// bird chirp: small group of FM blips, constant-power panned
function addChirp(L, R, rng, t0) {
  const pan = rng();
  const gL = Math.cos(pan * Math.PI / 2), gR = Math.sin(pan * Math.PI / 2);
  const blips = 2 + Math.floor(rng() * 3);
  const fBase = 2500 + rng() * 2500;
  for (let b = 0; b < blips; b++) {
    const st = t0 + b * (0.09 + rng() * 0.06);
    const d = 0.05 + rng() * 0.08;
    const fA = fBase * (0.9 + rng() * 0.2);
    const fB = fBase * (0.6 + rng() * 0.8);
    const amp = 0.05 + rng() * 0.04;
    addOsc(L, { freq: fA, freqEnd: fB, start: st, dur: d, amp: amp * gL, attack: 0.008, decay: d * 0.35 });
    addOsc(R, { freq: fA, freqEnd: fB, start: st, dur: d, amp: amp * gR, attack: 0.008, decay: d * 0.35 });
  }
}

// cricket: trains of short carrier pulses with a regular rhythm
function addCricket(dst, { carrier = 4200, period = 1.2, trainLen = 0.35, pulseRate = 18, total, rng, amp = 0.04 }) {
  for (let t0 = rng() * period; t0 < total; t0 += period) {
    const a = amp * (0.7 + rng() * 0.6);
    const nPulses = Math.floor(trainLen * pulseRate);
    for (let p = 0; p < nPulses; p++) {
      addOsc(dst, { freq: carrier, start: t0 + p / pulseRate, dur: 0.012, amp: a, attack: 0.002, decay: 0.004 });
    }
  }
}

// stereo pad voice: detuned L/R pair + loop-periodic amp LFO (k cycles/loop)
function addPadVoice(L, R, { note, dur, loopDur, amp, k, phase }) {
  const f = freq(note), det = 1.0012;
  addOsc(L, { freq: f * det, dur, amp, attack: 0.1, sustain: 1, release: 0.1, lfo: { freq: k / loopDur, depth: 0.35, phase } });
  addOsc(R, { freq: f / det, dur, amp, attack: 0.1, sustain: 1, release: 0.1, lfo: { freq: k / loopDur, depth: 0.35, phase: phase + 0.9 } });
}

// ============================================================ SFX (mono)
function woof(dst, rng, t0, dur, f0, f1, amp, bodyAmp) {
  // noise transient at onset
  addNoise(dst, { start: t0, dur: 0.025, amp: amp * 0.6, attack: 0.001, decay: 0.008, rng, filter: (x) => highpass(x, 1200) });
  // saw + square with pitch drop, plus sub-sine body
  addOsc(dst, { freq: f0, freqEnd: f1, start: t0, dur, type: 'saw', amp, attack: 0.004, decay: dur * 0.35 });
  addOsc(dst, { freq: f0 * 0.998, freqEnd: f1 * 0.998, start: t0, dur, type: 'square', amp: amp * 0.5, attack: 0.004, decay: dur * 0.3 });
  addOsc(dst, { freq: f0 / 2, freqEnd: f1 / 2, start: t0, dur, amp: bodyAmp, attack: 0.005, decay: dur * 0.4 });
}

function shapeBark(x) {
  const low = lowpass(x, 1400);
  const form = bandpass(x, 800, 1.1); // formant-ish band
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = low[i] * 0.8 + form[i] * 0.5;
  return out;
}

function sfxBark() {
  const rng = mulberry32(101);
  const x = buf(0.35);
  woof(x, rng, 0.0, 0.14, 400, 180, 0.6, 0.25);
  woof(x, rng, 0.17, 0.15, 370, 170, 0.55, 0.22);
  return shapeBark(x);
}

function sfxBarkDeep() {
  const rng = mulberry32(102);
  const x = buf(0.4);
  woof(x, rng, 0.0, 0.3, 300, 120, 0.6, 0.5);
  return shapeBark(x);
}

function sfxCollect() {
  const rng = mulberry32(103);
  let x = buf(0.5);
  addBell(x, { freq: freq('C6'), start: 0, dur: 0.45, amp: 0.5 });
  addBell(x, { freq: freq('E6'), start: 0.14, dur: 0.35, amp: 0.45 });
  addNoise(x, { start: 0, dur: 0.008, amp: 0.15, attack: 0.001, decay: 0.002, rng, filter: (n) => highpass(n, 3000) });
  return reverb(x, { mix: 0.2 });
}

function sfxDiscover() {
  const rng = mulberry32(104);
  let x = buf(1.2);
  ['C5', 'E5', 'G5', 'C6'].forEach((n, i) =>
    addBell(x, { freq: freq(n), start: i * 0.14, dur: 0.7, amp: 0.42 }));
  // shimmer: highpassed noise swell
  addNoise(x, {
    start: 0.1, dur: 0.9, amp: 0.12, rng,
    filter: (n) => highpass(n, 6000),
    env: (t) => (t < 0.5 ? t / 0.5 : Math.exp(-(t - 0.5) / 0.2)),
  });
  return reverb(x, { mix: 0.3 });
}

function sfxTeach() {
  const rng = mulberry32(105);
  let x = buf(0.9);
  // page turn: bandpassed noise sweeping up
  addNoise(x, {
    start: 0, dur: 0.3, amp: 0.22, rng,
    filter: (n) => bandpassVar(n, (t) => 600 * Math.pow(2400 / 600, t / 0.3), 1.5),
    env: (t) => Math.sin(Math.PI * Math.min(t / 0.3, 1)),
  });
  // warm kalimba-ish D5
  addOsc(x, { freq: freq('D5'), start: 0.28, dur: 0.6, amp: 0.5, attack: 0.003, decay: 0.25 });
  addOsc(x, { freq: freq('D5') * 2, start: 0.28, dur: 0.4, amp: 0.12, attack: 0.003, decay: 0.15 });
  addOsc(x, { freq: freq('D5') * 3.9, start: 0.28, dur: 0.15, amp: 0.08, attack: 0.002, decay: 0.05 });
  x = lowpass(x, 4000);
  return reverb(x, { mix: 0.15 });
}

function sfxLevelup() {
  const rng = mulberry32(106);
  let x = buf(1.6);
  const chords = [
    ['C4', 'E4', 'G4'], // I
    ['F4', 'A4', 'C5'], // IV
    ['G4', 'B4', 'D5'], // V
    ['C5', 'E5', 'G5'], // I
  ];
  chords.forEach((chord, ci) => {
    const t0 = ci * 0.38;
    addTimp(x, rng, t0, 0.5);
    chord.forEach((n, ni) =>
      addBrass(x, { freq: freq(n), start: t0 + ni * 0.07, dur: ci === 3 ? 0.45 : 0.34, amp: 0.22 }));
  });
  x = lowpass(x, 3200);
  return reverb(x, { mix: 0.25 });
}

function sfxComplete() {
  const rng = mulberry32(107);
  let x = buf(2.2);
  // major add9 pad bloom
  ['C3', 'C4', 'E4', 'G4', 'D5'].forEach((n) => {
    const f = freq(n);
    for (const det of [0.9976, 1.0024]) {
      addOsc(x, { freq: f * det, dur: 2.2, amp: 0.07, attack: 0.6, sustain: 0.9, release: 0.5, decay: 0.4 });
    }
  });
  // bell melody
  [['C5', 0.35], ['E5', 0.6], ['G5', 0.85], ['C6', 1.1], ['E6', 1.4]]
    .forEach(([n, t]) => addBell(x, { freq: freq(n), start: t, dur: 0.8, amp: 0.38 }));
  // sparkle rain
  for (let i = 0; i < 26; i++) {
    addOsc(x, {
      freq: 1800 + rng() * 4500, start: 0.2 + rng() * 1.9, dur: 0.25,
      amp: 0.04 + rng() * 0.08, attack: 0.003, decay: 0.05,
    });
  }
  return reverb(x, { mix: 0.35 });
}

function sfxQuest() {
  let x = buf(0.6);
  addHorn(x, { freq: freq('A4'), start: 0, dur: 0.24, amp: 0.5 });
  addHorn(x, { freq: freq('D5'), start: 0.26, dur: 0.34, amp: 0.5 });
  x = lowpass(x, 2500);
  return reverb(x, { mix: 0.15 });
}

function sfxQuestComplete() {
  const rng = mulberry32(108);
  let x = buf(1.8);
  [['A4', 0, 0.18], ['D5', 0.16, 0.18], ['F#5', 0.32, 0.18], ['A5', 0.48, 0.9]]
    .forEach(([n, t, d]) => addHorn(x, { freq: freq(n), start: t, dur: d, amp: 0.42 }));
  [['D5', 0.48], ['A5', 0.62], ['D6', 0.78]]
    .forEach(([n, t]) => addBell(x, { freq: freq(n), start: t, dur: 0.9, amp: 0.3 }));
  // crowd-cheer-like filtered noise swell
  addNoise(x, {
    start: 0.5, dur: 1.3, amp: 0.2, rng, filter: (n) => bandpass(n, 1000, 0.6),
    env: (t) => (t < 0.55 ? t / 0.55 : Math.exp(-(t - 0.55) / 0.5)),
  });
  addNoise(x, {
    start: 0.5, dur: 1.3, amp: 0.07, rng, filter: (n) => bandpass(n, 2500, 0.8),
    env: (t) => (t < 0.55 ? t / 0.55 : Math.exp(-(t - 0.55) / 0.4)),
  });
  return reverb(x, { mix: 0.3 });
}

function sfxError() {
  const rng = mulberry32(109);
  const x = buf(0.4);
  addOsc(x, { freq: 220, freqEnd: 110, dur: 0.25, amp: 0.6, attack: 0.004, decay: 0.09 });
  addNoise(x, { dur: 0.08, amp: 0.25, attack: 0.001, decay: 0.03, rng, filter: (n) => lowpass(n, 400) });
  return x;
}

function sfxSplash() {
  const rng = mulberry32(110);
  let x = buf(0.6);
  addNoise(x, {
    dur: 0.45, amp: 0.7, attack: 0.004, decay: 0.14, rng,
    filter: (n) => lowpassSweep(n, 6000, 400),
  });
  // droplet pings
  addOsc(x, { freq: 1400, freqEnd: 900, start: 0.32, dur: 0.08, amp: 0.25, attack: 0.002, decay: 0.03 });
  addOsc(x, { freq: 1100, freqEnd: 700, start: 0.45, dur: 0.07, amp: 0.2, attack: 0.002, decay: 0.025 });
  return x;
}

function sfxStepGrass() {
  const rng = mulberry32(111);
  const x = buf(0.15);
  addNoise(x, { dur: 0.15, amp: 0.6, attack: 0.008, decay: 0.045, rng, filter: (n) => bandpass(n, 2200, 0.8) });
  return x;
}

function sfxStepStone() {
  const rng = mulberry32(112);
  const x = buf(0.12);
  addNoise(x, { dur: 0.015, amp: 0.5, attack: 0.001, decay: 0.004, rng, filter: (n) => highpass(n, 2500) });
  addOsc(x, { freq: 150, freqEnd: 70, dur: 0.09, amp: 0.6, attack: 0.002, decay: 0.03 });
  return x;
}

function sfxPenSuccess() {
  const rng = mulberry32(113);
  let x = buf(0.8);
  // wooden gate clack
  addNoise(x, { dur: 0.04, amp: 0.6, attack: 0.001, decay: 0.012, rng, filter: (n) => bandpass(n, 1400, 2) });
  addOsc(x, { freq: 320, freqEnd: 180, dur: 0.05, amp: 0.25, attack: 0.001, decay: 0.015 });
  // happy baa: saw with vibrato + tremolo through vowel-ish swept formant
  const baa = buf(0.8);
  addOsc(baa, {
    freq: 200, start: 0.08, dur: 0.54, type: 'saw', amp: 0.8,
    attack: 0.04, sustain: 0.7, release: 0.15, decay: 0.1,
    vibFreq: 6, vibDepth: 0.02, tremFreq: 7, tremDepth: 0.35,
  });
  const formant = bandpassVar(baa, (t) => {
    const bt = t - 0.08;
    if (bt < 0) return 500;
    if (bt < 0.25) return 500 + (700 - 500) * (bt / 0.25);
    return 700 + (400 - 700) * Math.min((bt - 0.25) / 0.29, 1);
  }, 4);
  for (let i = 0; i < x.length; i++) x[i] += baa[i] * 0.15 + formant[i] * 0.9;
  // chime
  addBell(x, { freq: freq('E6'), start: 0.55, dur: 0.25, amp: 0.28 });
  return reverb(x, { mix: 0.15 });
}

// ================================================================== MAIN
const LOOP = 24;        // seamless loop length for ambients
const FADE = 2;         // crossfade tail folded into head
const manifest = [];

function finish(name, channels, durSec) {
  let peak = 0;
  for (const ch of channels) for (const v of ch) { const a = Math.abs(v); if (a > peak) peak = a; }
  const g = peak > 0 ? NORM_PEAK / peak : 1;
  const scaled = channels.map((ch) => { const y = new Float32Array(ch.length); for (let i = 0; i < ch.length; i++) y[i] = ch[i] * g; return y; });
  const bytes = writeWav(join(OUT_DIR, `${name}.wav`), scaled);
  manifest.push({ file: `${name}.wav`, dur: durSec, peakDb: (20 * Math.log10(NORM_PEAK)).toFixed(2), bytes });
  console.log(`✓ ${name}.wav  ${durSec.toFixed(2)}s  ${(bytes / 1024).toFixed(0)} KiB`);
}

mkdirSync(OUT_DIR, { recursive: true });

// ---- 1. bark — two-syllable puppy woof-woof ----------------------------
{
  const d = 0.35, x = buf(d), rng = mulberry32(11);
  for (const [t0, f0] of [[0, 430], [0.14, 380]]) {
    addOsc(x, { freq: f0, freqEnd: f0 * 0.45, start: t0, dur: 0.12, type: 'saw', amp: 0.5, attack: 0.006, decay: 0.05 });
    addOsc(x, { freq: f0 * 0.5, freqEnd: f0 * 0.24, start: t0, dur: 0.12, type: 'square', amp: 0.25, attack: 0.006, decay: 0.05 });
  }
  addNoise(x, { start: 0, dur: 0.03, amp: 0.3, rng, decay: 0.012, filter: (n) => bandpass(n, 1200, 0.8) });
  addNoise(x, { start: 0.14, dur: 0.03, amp: 0.22, rng, decay: 0.012, filter: (n) => bandpass(n, 1000, 0.8) });
  const formant = bandpass(x, 850, 1.1);
  const mixed = buf(d);
  for (let i = 0; i < d * SR; i++) mixed[i] = 0.55 * x[i] + 0.75 * formant[i];
  finish('bark', [reverb(mixed, { mix: 0.12 })], d);
}

// ---- 2. bark_deep — single grown-up woof --------------------------------
{
  const d = 0.4, x = buf(d), rng = mulberry32(22);
  addOsc(x, { freq: 300, freqEnd: 115, start: 0, dur: 0.3, type: 'saw', amp: 0.55, attack: 0.008, decay: 0.12 });
  addOsc(x, { freq: 150, freqEnd: 60, start: 0, dur: 0.3, type: 'square', amp: 0.3, attack: 0.008, decay: 0.1 });
  addNoise(x, { start: 0, dur: 0.04, amp: 0.25, rng, decay: 0.015, filter: (n) => bandpass(n, 700, 0.8) });
  const formant = bandpass(x, 600, 1.0);
  const mixed = buf(d);
  for (let i = 0; i < d * SR; i++) mixed[i] = 0.5 * x[i] + 0.8 * formant[i];
  finish('bark_deep', [reverb(mixed, { mix: 0.14 })], d);
}

// ---- 3. collect — pickup sparkle chime -----------------------------------
{
  const d = 0.5, x = buf(d);
  addBell(x, { freq: freq('C6'), start: 0, dur: 0.35, amp: 0.5 });
  addBell(x, { freq: freq('E6'), start: 0.09, dur: 0.4, amp: 0.45 });
  addNoise(x, { start: 0, dur: 0.02, amp: 0.15, rng: mulberry32(3), decay: 0.006, filter: (n) => highpass(n, 4000) });
  finish('collect', [reverb(x, { mix: 0.18 })], d);
}

// ---- 4. discover — discovery fanfare -------------------------------------
{
  const d = 1.2, x = buf(d), rng = mulberry32(44);
  ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => addBell(x, { freq: freq(n), start: i * 0.09, dur: 0.7, amp: 0.4 }));
  addNoise(x, { start: 0.05, dur: 0.5, amp: 0.06, rng, attack: 0.25, decay: 0.3, filter: (n) => highpass(n, 6000) }); // shimmer swell
  finish('discover', [reverb(x, { mix: 0.28 })], d);
}

// ---- 5. teach — page turn + kalimba --------------------------------------
{
  const d = 0.9, x = buf(d), rng = mulberry32(55);
  addNoise(x, { start: 0, dur: 0.18, amp: 0.18, rng, attack: 0.02, decay: 0.07, filter: (n) => bandpass(n, 2600, 0.6) });
  addBell(x, { freq: freq('D5'), start: 0.16, dur: 0.6, amp: 0.32 });
  finish('teach', [reverb(x, { mix: 0.16 })], d);
}

// ---- 6. levelup — rising triumphant fanfare ------------------------------
{
  const d = 1.6, x = buf(d), rng = mulberry32(66);
  const chords = [['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5'], ['C5', 'E5', 'G5']];
  chords.forEach((ch, ci) => {
    const t0 = ci * 0.32;
    ch.forEach((n, ni) => addBrass(x, { freq: freq(n), start: t0 + ni * 0.045, dur: 0.34, amp: 0.14 }));
  });
  addTimp(x, rng, 0, 0.5); addTimp(x, rng, 0.96, 0.55); addTimp(x, rng, 1.28, 0.6);
  addBell(x, { freq: freq('C6'), start: 1.28, dur: 0.5, amp: 0.3 });
  finish('levelup', [reverb(x, { mix: 0.2 })], d);
}

// ---- 7. complete — warm victory bloom ------------------------------------
{
  const d = 2.2, x = buf(d), rng = mulberry32(77);
  ['C4', 'E4', 'G4', 'B4'].forEach((n, i) => { // pad bloom
    addOsc(x, { freq: freq(n) * 1.003, start: 0.05 + i * 0.03, dur: 1.9, amp: 0.07, attack: 0.5, sustain: 1, release: 0.6, decay: 0.3, vibFreq: 4.5, vibDepth: 0.003 });
  });
  ['E5', 'G5', 'C6', 'E6', 'G6'].forEach((n, i) => addBell(x, { freq: freq(n), start: 0.25 + i * 0.22, dur: 0.8, amp: 0.28 }));
  for (let i = 0; i < 14; i++) { // sparkle rain
    addBell(x, { freq: 1500 + Math.floor(rng() * 2500), start: 0.9 + rng() * 1.1, dur: 0.25, amp: 0.06 });
  }
  finish('complete', [reverb(x, { mix: 0.3, fb: 0.4 })], d);
}

// ---- 8. quest — horn call -------------------------------------------------
{
  const d = 0.6, x = buf(d);
  addHorn(x, { freq: freq('A4'), start: 0, dur: 0.22, amp: 0.4 });
  addHorn(x, { freq: freq('D5'), start: 0.2, dur: 0.36, amp: 0.45 });
  finish('quest', [reverb(x, { mix: 0.18 })], d);
}

// ---- 9. quest_complete — celebration --------------------------------------
{
  const d = 1.8, x = buf(d), rng = mulberry32(99);
  addHorn(x, { freq: freq('D5'), start: 0, dur: 0.25, amp: 0.4 });
  addHorn(x, { freq: freq('G5'), start: 0.22, dur: 0.25, amp: 0.4 });
  addHorn(x, { freq: freq('B5'), start: 0.44, dur: 0.3, amp: 0.42 });
  addHorn(x, { freq: freq('G5'), start: 0.74, dur: 0.7, amp: 0.45 });
  ['D6', 'G6'].forEach((n, i) => addBell(x, { freq: freq(n), start: 0.8 + i * 0.12, dur: 0.7, amp: 0.25 }));
  addNoise(x, { start: 0.7, dur: 0.9, amp: 0.1, rng, attack: 0.45, decay: 0.5, filter: (n) => bandpass(n, 1600, 0.5) }); // cheer-ish swell
  finish('quest_complete', [reverb(x, { mix: 0.26 })], d);
}

// ---- 10. error — soft bonk -------------------------------------------------
{
  const d = 0.4, x = buf(d), rng = mulberry32(1010);
  addOsc(x, { freq: 220, freqEnd: 110, start: 0, dur: 0.3, amp: 0.5, attack: 0.004, decay: 0.1 });
  addNoise(x, { start: 0, dur: 0.05, amp: 0.15, rng, decay: 0.02, filter: (n) => lowpass(n, 500) });
  finish('error', [x], d);
}

// ---- 11. splash -------------------------------------------------------------
{
  const d = 0.6, x = buf(d), rng = mulberry32(1111);
  addNoise(x, { start: 0, dur: 0.3, amp: 0.5, rng, attack: 0.004, decay: 0.12, filter: (n) => lowpassSweep(n, 6000, 400) });
  addOsc(x, { freq: 900, freqEnd: 1400, start: 0.32, dur: 0.06, amp: 0.12, attack: 0.004, decay: 0.02 });
  addOsc(x, { freq: 1200, freqEnd: 1800, start: 0.42, dur: 0.05, amp: 0.09, attack: 0.004, decay: 0.02 });
  finish('splash', [reverb(x, { mix: 0.15 })], d);
}

// ---- 12/13. steps ------------------------------------------------------------
{
  const d = 0.15, x = buf(d), rng = mulberry32(1212);
  addNoise(x, { start: 0, dur: 0.1, amp: 0.4, rng, attack: 0.01, decay: 0.045, filter: (n) => bandpass(n, 2200, 0.7) });
  finish('step_grass', [x], d);
}
{
  const d = 0.12, x = buf(d), rng = mulberry32(1313);
  addNoise(x, { start: 0, dur: 0.03, amp: 0.3, rng, attack: 0.002, decay: 0.008, filter: (n) => highpass(n, 3000) });
  addOsc(x, { freq: 160, freqEnd: 90, start: 0, dur: 0.09, amp: 0.3, attack: 0.003, decay: 0.03 });
  finish('step_stone', [x], d);
}

// ---- 14. pen_success — gate clack + happy baa + chime -----------------------
{
  const d = 0.8, x = buf(d), rng = mulberry32(1414);
  addNoise(x, { start: 0, dur: 0.04, amp: 0.35, rng, attack: 0.002, decay: 0.012, filter: (n) => bandpass(n, 900, 1.2) });
  addOsc(x, { freq: 520, freqEnd: 740, start: 0.06, dur: 0.16, type: 'saw', amp: 0.3, attack: 0.02, decay: 0.09, vibFreq: 7, vibDepth: 0.02 });
  addOsc(x, { freq: 740, freqEnd: 420, start: 0.22, dur: 0.3, type: 'saw', amp: 0.28, attack: 0.02, decay: 0.13, vibFreq: 6, vibDepth: 0.025 });
  addOsc(x, { freq: 370, freqEnd: 210, start: 0.06, dur: 0.46, type: 'square', amp: 0.1, attack: 0.02, decay: 0.2 });
  addBell(x, { freq: freq('G5'), start: 0.4, dur: 0.4, amp: 0.22 });
  finish('pen_success', [reverb(x, { mix: 0.15 })], d);
}

// ---- 15. ambient_farm — morning meadow (24s seamless stereo) -----------------
{
  const total = LOOP + FADE, rng = mulberry32(2024);
  const L = buf(total), R = buf(total);
  // pad: C major add9, loop-periodic LFOs
  const pad = [['C3', 0.05, 3, 0], ['G3', 0.045, 4, 1.3], ['E4', 0.04, 5, 2.1], ['D5', 0.03, 6, 0.7]];
  for (const [note, amp, k, phase] of pad) addPadVoice(L, R, { note, dur: total, loopDur: LOOP, amp, k, phase });
  // breeze: decorrelated pink-ish noise, slow swells
  for (const [ch, seed] of [[L, 7], [R, 8]]) {
    const r = mulberry32(seed);
    addNoise(ch, { start: 0, dur: total, amp: 0.05, rng: r, env: (t) => 0.6 + 0.4 * Math.sin(TAU * (2 * t / LOOP) + seed), filter: (n) => lowpass(n, 800) });
  }
  // distant rumble
  addNoise(L, { start: 0, dur: total, amp: 0.03, rng: mulberry32(9), env: (t) => 0.5 + 0.5 * Math.sin(TAU * t / LOOP), filter: (n) => lowpass(n, 120) });
  // birds: chirps only in the safe window (away from the fold seam)
  for (let i = 0; i < 16; i++) addChirp(L, R, rng, 1 + rng() * (LOOP - FADE - 3));
  finish('ambient_farm', foldLoop(reverbStereo(L, R, 0.1), LOOP, FADE), LOOP);
}

// ---- 16. ambient_forest — deep woods -----------------------------------------
{
  const total = LOOP + FADE, rng = mulberry32(3033);
  const L = buf(total), R = buf(total);
  const pad = [['A2', 0.055, 2, 0], ['E3', 0.05, 3, 2.2], ['C4', 0.04, 4, 1.1], ['B4', 0.028, 5, 3.0], ['G4', 0.03, 7, 0.5]];
  for (const [note, amp, k, phase] of pad) addPadVoice(L, R, { note, dur: total, loopDur: LOOP, amp, k, phase });
  // wind through leaves
  for (const [ch, seed] of [[L, 21], [R, 22]]) {
    addNoise(ch, { start: 0, dur: total, amp: 0.06, rng: mulberry32(seed), env: (t) => 0.5 + 0.5 * Math.sin(TAU * (3 * t / LOOP) + seed), filter: (n) => bandpass(n, 900, 0.4) });
  }
  // distant cuckoo: two-tone C5→G4, loop-periodic
  for (const t0 of [4.5, 12.5, 19.5]) {
    addOsc(L, { freq: freq('C5'), start: t0, dur: 0.22, amp: 0.05, attack: 0.02, sustain: 0.8, release: 0.06, vibFreq: 5, vibDepth: 0.004 });
    addOsc(R, { freq: freq('C5'), start: t0, dur: 0.22, amp: 0.035, attack: 0.02, sustain: 0.8, release: 0.06 });
    addOsc(L, { freq: freq('G4'), start: t0 + 0.3, dur: 0.26, amp: 0.035, attack: 0.02, sustain: 0.8, release: 0.06 });
    addOsc(R, { freq: freq('G4'), start: t0 + 0.3, dur: 0.26, amp: 0.05, attack: 0.02, sustain: 0.8, release: 0.06, vibFreq: 5, vibDepth: 0.004 });
  }
  finish('ambient_forest', foldLoop(reverbStereo(L, R, 0.12), LOOP, FADE), LOOP);
}

// ---- 17. ambient_night — starry meadow ----------------------------------------
{
  const total = LOOP + FADE, rng = mulberry32(4044);
  const L = buf(total), R = buf(total);
  const pad = [['F2', 0.05, 2, 0], ['C3', 0.045, 3, 1.7], ['A3', 0.035, 4, 0.9], ['E4', 0.025, 5, 2.6]];
  for (const [note, amp, k, phase] of pad) addPadVoice(L, R, { note, dur: total, loopDur: LOOP, amp, k, phase });
  // soft wind
  for (const [ch, seed] of [[L, 31], [R, 32]]) {
    addNoise(ch, { start: 0, dur: total, amp: 0.035, rng: mulberry32(seed), env: (t) => 0.5 + 0.5 * Math.sin(TAU * (2 * t / LOOP) + seed), filter: (n) => lowpass(n, 500) });
  }
  // crickets, decorrelated
  addCricket(L, { total, rng: mulberry32(51), period: 1.3, carrier: 4300, amp: 0.035 });
  addCricket(R, { total, rng: mulberry32(52), period: 1.7, carrier: 3900, amp: 0.03 });
  // one lonely owl hoot mid-loop
  addOsc(L, { freq: 420, freqEnd: 380, start: 11, dur: 0.5, amp: 0.045, attack: 0.06, sustain: 0.7, release: 0.2, vibFreq: 5.5, vibDepth: 0.01 });
  addOsc(R, { freq: 420, freqEnd: 380, start: 11.15, dur: 0.5, amp: 0.04, attack: 0.06, sustain: 0.7, release: 0.2, vibFreq: 5.2, vibDepth: 0.01 });
  finish('ambient_night', foldLoop(reverbStereo(L, R, 0.08), LOOP, FADE), LOOP);
}

// ---- manifest ---------------------------------------------------------------
console.log('\n=== SFX MANIFEST (all normalized to -3 dBFS peak) ===');
for (const m of manifest) console.log(`${m.file.padEnd(22)} ${m.dur.toFixed(2)}s  ${(m.bytes / 1024).toFixed(0).padStart(5)} KiB`);
console.log(`\n${manifest.length} files → ${OUT_DIR}`);

// ============================================== ambients (stereo, seamless)
const LOOP_DUR = 24, LOOP_TAIL = 2;

function ambientFarm() {
  const n = Math.round((LOOP_DUR + LOOP_TAIL) * SR);
  let L = new Float32Array(n), R = new Float32Array(n);
  const rng = mulberry32(20240);

  // morning pad: C major add9, very quiet, slow periodic LFOs
  ['C3', 'G3', 'E4', 'D4'].forEach((note, i) =>
    addPadVoice(L, R, { note, dur: LOOP_DUR + LOOP_TAIL, loopDur: LOOP_DUR, amp: 0.022 - i * 0.003, k: i + 1, phase: i * 1.7 }));

  // gentle breeze: pink-ish noise (white → two one-pole LPs), slow amp swell
  for (const [ch, seed, ph] of [[L, 11, 0], [R, 12, 1.3]]) {
    let w = lowpass(lowpass(noiseBuf(n, mulberry32(seed)), 800), 800);
    for (let i = 0; i < n; i++) {
      const a = 0.05 * (1 + 0.6 * Math.sin(TAU * (1 / LOOP_DUR) * (i / SR) + ph));
      ch[i] += w[i] * a;
    }
  }

  // distant low rumble
  const rum = lowpass(lowpass(noiseBuf(n, mulberry32(13)), 120), 120);
  for (let i = 0; i < n; i++) { L[i] += rum[i] * 0.35; R[i] += rum[i] * 0.35; }

  // sporadic bird chirps (tail fold keeps the seam clean)
  for (let e = 0; e < 15; e++) addChirp(L, R, rng, 0.5 + rng() * (LOOP_DUR + LOOP_TAIL - 1.5));

  [L, R] = reverbStereo(L, R, 0.12);
  return foldLoop([L, R], LOOP_DUR, LOOP_TAIL);
}

function ambientForest() {
  const n = Math.round((LOOP_DUR + LOOP_TAIL) * SR);
  let L = new Float32Array(n), R = new Float32Array(n);

  // darker pad: Am9
  ['A2', 'E3', 'B3', 'C4'].forEach((note, i) =>
    addPadVoice(L, R, { note, dur: LOOP_DUR + LOOP_TAIL, loopDur: LOOP_DUR, amp: 0.02 - i * 0.002, k: i + 1, phase: i * 2.1 }));

  // wind through leaves: bandpassed noise 400–2k with slow swells,
  // independent noise seeds per side for stereo decorrelation
  for (const [ch, seed, ph] of [[L, 21, 0], [R, 22, 2.1]]) {
    const w = noiseBuf(n, mulberry32(seed));
    const leaves = bandpassVar(w, (t) => 900 * (1 + 0.6 * Math.sin(TAU * (2 / LOOP_DUR) * t + ph)), 0.8);
    for (let i = 0; i < n; i++) {
      const a = 0.55 * (1 + 0.7 * Math.sin(TAU * (3 / LOOP_DUR) * (i / SR) + ph * 1.7));
      ch[i] += leaves[i] * a;
    }
  }

  // distant cuckoo two-tone (C5 → G4) at loop-periodic times, alternating pan
  const cuckoo = (t0, pan) => {
    const gL = Math.cos(pan * Math.PI / 2) * 0.06, gR = Math.sin(pan * Math.PI / 2) * 0.06;
    addOsc(L, { freq: freq('C5'), start: t0, dur: 0.28, amp: gL, attack: 0.03, sustain: 0.8, release: 0.1 });
    addOsc(R, { freq: freq('C5'), start: t0, dur: 0.28, amp: gR, attack: 0.03, sustain: 0.8, release: 0.1 });
    addOsc(L, { freq: freq('G4'), freqEnd: freq('G4') * 0.97, start: t0 + 0.38, dur: 0.4, amp: gL, attack: 0.03, sustain: 0.8, release: 0.12 });
    addOsc(R, { freq: freq('G4'), freqEnd: freq('G4') * 0.97, start: t0 + 0.38, dur: 0.4, amp: gR, attack: 0.03, sustain: 0.8, release: 0.12 });
  };
  cuckoo(3, 0.25); cuckoo(11, 0.75); cuckoo(19, 0.4);

  [L, R] = reverbStereo(L, R, 0.18);
  return foldLoop([L, R], LOOP_DUR, LOOP_TAIL);
}

function ambientNight() {
  const n = Math.round((LOOP_DUR + LOOP_TAIL) * SR);
  let L = new Float32Array(n), R = new Float32Array(n);

  // very low warm pad
  ['C3', 'G3', 'C4'].forEach((note, i) =>
    addPadVoice(L, R, { note, dur: LOOP_DUR + LOOP_TAIL, loopDur: LOOP_DUR, amp: 0.02 - i * 0.003, k: i + 1, phase: i * 1.3 }));

  // cricket texture: two voices, periods divide 24 s → loop-periodic rhythm
  addCricket(L, { carrier: 4200, period: 1.2, trainLen: 0.35, pulseRate: 18, total: LOOP_DUR + LOOP_TAIL, rng: mulberry32(31), amp: 0.045 });
  addCricket(R, { carrier: 3900, period: 1.6, trainLen: 0.3, pulseRate: 16, total: LOOP_DUR + LOOP_TAIL, rng: mulberry32(32), amp: 0.04 });

  // soft wind
  for (const [ch, seed, ph] of [[L, 33, 0], [R, 34, 0.8]]) {
    const w = lowpass(lowpass(noiseBuf(n, mulberry32(seed)), 500), 500);
    for (let i = 0; i < n; i++) {
      const a = 0.045 * (1 + 0.5 * Math.sin(TAU * (1 / LOOP_DUR) * (i / SR) + ph));
      ch[i] += w[i] * a;
    }
  }

  [L, R] = reverbStereo(L, R, 0.12);
  return foldLoop([L, R], LOOP_DUR, LOOP_TAIL);
}

// -------------------------------------------------------------------- main
function finish(name, channels, manifest) {
  let peak = 0;
  for (const c of channels) {
    for (let i = 0; i < c.length; i++) {
      const a = Math.abs(c[i]);
      if (a > peak) peak = a;
    }
  }
  const g = NORM_PEAK / (peak || 1);
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= g;
  const bytes = writeWav(join(OUT_DIR, name), channels);
  manifest.push({ name, dur: channels[0].length / SR, peak: NORM_PEAK, bytes });
}

mkdirSync(OUT_DIR, { recursive: true });
const manifest = [];
const jobs = [
  ['bark.wav', () => [sfxBark()]],
  ['bark_deep.wav', () => [sfxBarkDeep()]],
  ['collect.wav', () => [sfxCollect()]],
  ['discover.wav', () => [sfxDiscover()]],
  ['teach.wav', () => [sfxTeach()]],
  ['levelup.wav', () => [sfxLevelup()]],
  ['complete.wav', () => [sfxComplete()]],
  ['quest.wav', () => [sfxQuest()]],
  ['quest_complete.wav', () => [sfxQuestComplete()]],
  ['error.wav', () => [sfxError()]],
  ['splash.wav', () => [sfxSplash()]],
  ['step_grass.wav', () => [sfxStepGrass()]],
  ['step_stone.wav', () => [sfxStepStone()]],
  ['pen_success.wav', () => [sfxPenSuccess()]],
  ['ambient_farm.wav', ambientFarm],
  ['ambient_forest.wav', ambientForest],
  ['ambient_night.wav', ambientNight],
];

for (const [name, build] of jobs) finish(name, build(), manifest);

console.log(`\nWrote ${manifest.length} files to ${OUT_DIR}\n`);
console.log(`${'file'.padEnd(22)} ${'dur(s)'.padStart(7)} ${'peak(dB)'.padStart(9)} ${'bytes'.padStart(10)}`);
for (const m of manifest) {
  const db = (20 * Math.log10(m.peak)).toFixed(1);
  console.log(`${m.name.padEnd(22)} ${m.dur.toFixed(2).padStart(7)} ${db.padStart(9)} ${String(m.bytes).padStart(10)}`);
}
